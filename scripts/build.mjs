// Construit le site publiable dans public/ : JS et CSS minifiés et empreints, pages HTML générées, SEO, en-têtes de sécurité.
// Usage : npm run build   (SITE_URL=https://votre-domaine npm run build pour fixer l'adresse du site)
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, rmSync, readdirSync, existsSync, copyFileSync } from 'node:fs';
import { join, dirname, extname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'src'); const OUT = join(root, 'public');
const SITE = (process.env.SITE_URL || 'https://mixte-tech.example').replace(/\/$/, '');
const TODAY = new Date().toISOString().slice(0, 10);
rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
const write = (rel, data) => { const f = join(OUT, rel); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, data); };
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// ---------------------------------------------------------------- JavaScript et CSS
const entries = { public: 'main-public.js', app: 'main-app.js', admin: 'main-admin.js', delegue: 'main-delegate.js' };
const js = await build({ entryPoints: Object.fromEntries(Object.entries(entries).map(([k, v]) => [k, join(SRC, 'js', v)])), outdir: join(OUT, 'assets/js'), bundle: true, splitting: true, format: 'esm',
  minify: true, target: ['es2020'], entryNames: '[name]-[hash]', chunkNames: 'c/[name]-[hash]', metafile: true, legalComments: 'none', loader: { '.json': 'json' }, logLevel: 'warning' });
const css = await build({ entryPoints: { main: join(SRC, 'css/main.css') }, outdir: join(OUT, 'assets'), bundle: true, minify: true, entryNames: 'css/[name]-[hash]', assetNames: 'fonts/[name]-[hash]',
  loader: { '.woff2': 'file' }, metafile: true, logLevel: 'warning' });
const outputs = (m) => Object.entries(m.metafile.outputs).map(([k, v]) => ({ file: '/' + k.replace(/^.*?public\//, '').replace(/\\/g, '/'), ...v }));
const jsOut = outputs(js); const cssOut = outputs(css);
const entryUrl = (name) => jsOut.find((o) => o.entryPoint && o.entryPoint.endsWith(entries[name])).file;
const CSS = cssOut.find((o) => o.file.endsWith('.css')).file;
const fonts = cssOut.filter((o) => o.file.endsWith('.woff2')).map((o) => o.file);
const PRELOAD = fonts.filter((f) => /fredoka-700|nunito-400|nunito-700/.test(f)).map((f) => `<link rel="preload" href="${f}" as="font" type="font/woff2" crossorigin>`).join('\n');

// ---------------------------------------------------------------- Images et fichiers empreints
const assets = new Map();
function asset(rel) {
  if (assets.has(rel)) return assets.get(rel);
  const buf = readFileSync(join(SRC, 'assets', rel)); const hash = createHash('sha256').update(buf).digest('hex').slice(0, 8); const ext = extname(rel);
  const out = `assets/${dirname(rel)}/${basename(rel, ext)}-${hash}${ext}`; write(out, buf); assets.set(rel, '/' + out); return '/' + out;
}

// ---------------------------------------------------------------- Gabarits
const charter = JSON.parse(readFileSync(join(root, 'data/charter-v1.json'), 'utf8'));
const vars = { 'charter.title': esc(charter.title), 'charter.intro': esc(charter.intro), 'charter.principles': charter.principles.map((p) => `<li>${esc(p)}</li>`).join(''),
  'charter.articles': charter.articles.map((a, i) => `<h2>Article ${i + 1}. ${esc(a.title)}</h2><p>${esc(a.text)}</p>`).join('\n    '), site: SITE, css: CSS, preload: PRELOAD };
const fill = (tpl, extra) => tpl.replace(/\{\{([^}]+)\}\}/g, (m, k) => {
  k = k.trim();
  if (k.startsWith('asset:')) return asset(k.slice(6));
  if (k in extra) return extra[k];
  if (k.startsWith('js:')) return entryUrl(k.slice(3));
  if (k.startsWith('cur:')) return extra.path === k.slice(4) ? ' aria-current="page"' : '';
  if (k in vars) return vars[k];
  throw new Error(`Variable de gabarit inconnue : {{${k}}} (${extra.path})`);
});
// Typographie française : espace insécable avant : ; ! ? » % et après «, hors balises, scripts et code.
const typo = (html) => html.split(/(<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<pre[\s\S]*?<\/pre>|<code[\s\S]*?<\/code>|<[^>]+>)/g)
  .map((c, i) => (i % 2 ? c : c.replace(/ +([:;!?»%])/g, '&nbsp;$1').replace(/(«) +/g, '$1&nbsp;'))).join('');
const parse = (raw) => { const m = /^<!--(\{[\s\S]*?\})-->\s*/.exec(raw); if (!m) throw new Error('Page sans en-tête de métadonnées'); return { meta: JSON.parse(m[1]), body: raw.slice(m[0].length) }; };
const faqLd = (body) => { const items = [...body.matchAll(/<summary>([\s\S]*?)<\/summary><p>([\s\S]*?)<\/p>/g)].map((m) => ({ '@type': 'Question', name: m[1].replace(/<[^>]+>/g, ''), acceptedAnswer: { '@type': 'Answer', text: m[2].replace(/<[^>]+>/g, '') } }));
  return { '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: 'fr', mainEntity: items }; };
const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;

const site = readFileSync(join(SRC, 'layouts/site.html'), 'utf8'); const shell = readFileSync(join(SRC, 'layouts/shell.html'), 'utf8');
const sitemap = [];
for (const f of readdirSync(join(SRC, 'pages')).filter((x) => x.endsWith('.html'))) {
  const { meta, body } = parse(readFileSync(join(SRC, 'pages', f), 'utf8'));
  const content = fill(body, { path: meta.path }); const url = SITE + meta.path;
  const ldBlocks = [];
  if (meta.schema === 'home') ldBlocks.push(ld({ '@context': 'https://schema.org', '@type': 'Organization', name: 'Mixte-Tech', url: SITE, logo: SITE + asset('img/icon-512.png'), description: meta.description }),
    ld({ '@context': 'https://schema.org', '@type': 'WebSite', name: 'Mixte-Tech', url: SITE, inLanguage: 'fr' }));
  if (meta.schema === 'page' || meta.schema === 'faq') ldBlocks.push(ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Accueil', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: meta.title.split('|')[0].trim(), item: url }] }));
  if (meta.schema === 'faq') ldBlocks.push(ld(faqLd(body)));
  const html = typo(fill(site, { path: meta.path, title: esc(meta.title), description: esc(meta.description), canonical: url, robots: meta.robots || 'index, follow', jsonld: ldBlocks.join('\n'), content }));
  write(meta.file || (meta.path === '/' ? 'index.html' : meta.path.replace(/^\//, '') + 'index.html'), html);
  if (meta.schema !== 'none' && !(meta.robots || '').includes('noindex')) sitemap.push(meta.path);
}
for (const s of ['app', 'admin', 'delegue']) {
  write(`${s}/index.html`, fill(shell, { path: `/${s}/`, title: 'Mixte-Tech', 'js:SHELL': entryUrl(s) }));
}

// ---------------------------------------------------------------- Fichiers du site
write('config.js', readFileSync(join(SRC, 'config.js')));
const pdf = join(SRC, 'assets/docs/fiche-autorisation-parentale.pdf'); if (existsSync(pdf)) copyFileSync(pdf, join(OUT, 'fiche-autorisation-parentale.pdf'));
write('robots.txt', `User-agent: *\nAllow: /\nDisallow: /app/\nDisallow: /admin/\nDisallow: /delegue/\n\nSitemap: ${SITE}/sitemap.xml\n`);
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemap.map((p) => `  <url><loc>${SITE}${p}</loc><lastmod>${TODAY}</lastmod></url>`).join('\n')}\n</urlset>\n`);
write('manifest.webmanifest', JSON.stringify({ name: 'Mixte-Tech', short_name: 'Mixte-Tech', lang: 'fr', start_url: '/app/', scope: '/', display: 'standalone', background_color: '#fff8e6', theme_color: '#5b3fd0',
  icons: [{ src: asset('img/icon-192.png'), sizes: '192x192', type: 'image/png' }, { src: asset('img/icon-512.png'), sizes: '512x512', type: 'image/png', purpose: 'any maskable' }] }));
const CSP = "default-src 'self'; script-src 'self' https://challenges.cloudflare.com; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://*.supabase.co wss://*.supabase.co; frame-src https://challenges.cloudflare.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'; upgrade-insecure-requests";
const SEC = { 'Content-Security-Policy': CSP, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'Cross-Origin-Opener-Policy': 'same-origin' };
write('_headers', `/*\n${Object.entries(SEC).map(([k, v]) => `  ${k}: ${v}`).join('\n')}\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n\n/config.js\n  Cache-Control: no-cache\n`);
writeFileSync(join(root, 'firebase.json'), JSON.stringify({ hosting: { public: 'public', trailingSlash: true, cleanUrls: false, ignore: ['firebase.json', '**/.*', '**/node_modules/**'],
  headers: [{ source: '**', headers: Object.entries(SEC).map(([key, value]) => ({ key, value })) }, { source: '/assets/**', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] }, { source: '/config.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] }] } }, null, 2) + '\n');

const size = (re) => [...[...jsOut, ...cssOut].filter((o) => re.test(o.file))].reduce((n, o) => n + o.bytes, 0);
console.log(`Site construit dans public/ (${sitemap.length} pages indexables). JS ${Math.round(size(/\.js$/) / 1024)} Ko au total, CSS ${Math.round(size(/\.css$/) / 1024)} Ko, polices ${fonts.length}.`);
