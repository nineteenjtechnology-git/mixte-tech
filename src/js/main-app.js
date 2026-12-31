import { app } from './core/app.js';
import { t, $, icon } from './core/dom.js';
import { boot, demoBar, logout } from './core/boot.js';

const page = (loader, title) => ({ title, load: loader });
const PUBLIC = new Set(['/connexion', '/inscription', '/verification', '/mot-de-passe-oublie']);
const OPEN = new Set(['/profil', '/engagements']);
let cache = null;
const step = async () => {
  const p = (cache ||= await app.api.profile.get());
  return !p.completed ? '/profil' : !p.charter_accepted ? '/engagements' : null;
};
// Étapes obligatoires : profil, puis charte, avant toute autre page privée.
const gated = (loader, title) => page(async () => { const fn = await loader(); const path = () => (location.hash.slice(1) || '/').split('?')[0];
  return async (ctx) => { const s = await step(); if (s && !(OPEN.has(path()) && (path() === '/profil' || s === '/engagements'))) { ctx.go(s); return t.div(); } if (!s && path() === '/') { ctx.go('/equipe'); return t.div(); } return fn(ctx); }; }, title);
const m = (file, name) => () => import(`./pages/${file}.js`).then((x) => x[name]);
const routes = {
  '/': gated(async () => () => t.div()),
  '/connexion': page(m('auth', 'login'), 'Connexion'), '/inscription': page(m('auth', 'signup'), 'Créer mon compte'), '/verification': page(m('auth', 'verify'), 'Vérifiez votre e-mail'),
  '/mot-de-passe-oublie': page(m('auth', 'forgot'), 'Mot de passe oublié'), '/nouveau-mot-de-passe': page(m('auth', 'newPassword'), 'Nouveau mot de passe'),
  '/mfa': page(m('auth', 'mfa'), 'Double authentification'),
  '/profil': gated(m('onboarding', 'profile'), 'Votre profil'), '/engagements': gated(m('onboarding', 'charter'), 'Charte d’égalité'),
  '/equipe': gated(m('team', 'view'), 'Mon équipe'), '/equipe/creer': gated(m('team', 'create'), 'Créer mon équipe'), '/equipe/rejoindre': gated(m('team', 'join'), 'Rejoindre une équipe'), '/equipe/gerer': gated(m('team', 'manage'), 'Gérer l’équipe'),
  '/test': gated(m('exam', 'intro'), 'Test d’entrée'), '/test/passage': gated(m('exam', 'passage'), 'Test d’entrée'),
  '/resultats': gated(m('account', 'results'), 'Résultats'), '/documents': gated(m('account', 'documents'), 'Mes documents'),
};
routes['*'] = routes['/'];
const guard = (path) => {
  const s = app.session;
  if (path === '/nouveau-mot-de-passe') return s ? null : '/connexion';
  if (PUBLIC.has(path)) return s && path !== '/verification' ? '/' : null;
  return s ? null : '/connexion?next=' + encodeURIComponent(path);
};
const ITEMS = [['/equipe', 'Mon équipe'], ['/test', 'Test d’entrée'], ['/resultats', 'Résultats'], ['/documents', 'Mes documents'], ['/profil', 'Mon profil']];
function layout(outlet) {
  outlet.className = 'app-main';
  const root = $('#root'); const logo = root.dataset.logo;
  const bar = t.header({ class: 'app-bar' }); const holder = t.div({ class: 'app' });
  const paint = () => {
    const path = (location.hash.slice(1) || '/').split('?')[0];
    const panel = t.nav({ id: 'menu-panel', class: 'menu-panel', hidden: true, 'aria-label': 'Menu' }, ...ITEMS.map(([p, l]) => t.a({ href: '#' + p, 'aria-current': path.startsWith(p) ? 'page' : null }, l)), t.a({ href: '/' }, 'Retour au site'), t.button({ type: 'button', onclick: logout }, 'Se déconnecter'));
    const btn = t.button({ id: 'menu-btn', class: 'menu-btn', type: 'button', 'aria-label': 'Menu', 'aria-expanded': 'false', 'aria-controls': 'menu-panel', onclick: () => { const open = panel.hidden; panel.hidden = !open; btn.setAttribute('aria-expanded', String(open)); } }, icon('menu'));
    bar.replaceChildren(...[t.a({ class: 'brand', href: '/' }, t.img({ src: logo, width: 40, height: 40, alt: '' }), 'Mixte-Tech'), app.session ? btn : null, app.session ? panel : null].filter(Boolean));
  };
  paint(); document.addEventListener('route', paint);
  document.addEventListener('click', (e) => { const p = $('#menu-panel'); if (p && !p.hidden && !e.target.closest('#menu-panel,#menu-btn')) { p.hidden = true; $('#menu-btn')?.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('#menu-panel')?.setAttribute('hidden', ''); $('#menu-btn')?.focus(); } });
  holder.append(bar, outlet);
  return [demoBar(), holder];
}
(async () => {
  const qs = new URLSearchParams(location.search); if (qs.get('src')) sessionStorage.setItem('mt-src', qs.get('src').slice(0, 20)); if (qs.get('ref')) sessionStorage.setItem('mt-ref', qs.get('ref').slice(0, 24));
  await boot({ shell: 'app', allowed: ['participant'], routes, layout, guard });
  if (app.api?.profile) for (const k of ['save', 'acceptCharter']) { const f = app.api.profile[k]; app.api.profile[k] = async (...a) => { const r = await f(...a); cache = null; return r; }; }
})();
