// Serveur local minimal pour public/ : npm run serve  (http://localhost:8080)
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, normalize, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public'); const port = Number(process.env.PORT) || 8080;
// Applique les mêmes en-têtes de sécurité que la production (bloc /* de public/_headers), CSP comprise.
const SEC = existsSync(join(root, '_headers')) ? Object.fromEntries(readFileSync(join(root, '_headers'), 'utf8').split('\n\n')[0].split('\n').slice(1).map((l) => l.trim().split(/: (.+)/).slice(0, 2))) : {};
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2', '.pdf': 'application/pdf', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
createServer((req, res) => {
  let p = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, ''); let f = join(root, p);
  if (existsSync(f) && statSync(f).isDirectory()) { if (!p.endsWith('/')) { res.writeHead(301, { Location: p + '/' }); return res.end(); } f = join(f, 'index.html'); }
  if (!existsSync(f)) { res.writeHead(404, { 'Content-Type': T['.html'], ...SEC }); return res.end(readFileSync(join(root, '404.html'))); }
  res.writeHead(200, { ...SEC, 'Content-Type': T[extname(f)] || 'application/octet-stream', 'Cache-Control': p.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache' }); res.end(readFileSync(f));
}).listen(port, () => console.log(`http://localhost:${port}`));
