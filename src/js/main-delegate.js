import { app } from './core/app.js';
import { t } from './core/dom.js';
import { boot, demoBar, logout } from './core/boot.js';

const NAV = [['/', 'Tableau de bord'], ['/actions', 'Mes actions'], ['/prospectus', 'Prospectus']];
const page = (name, title) => ({ title, load: () => import('./delegate/pages.js').then((x) => x[name]) });
const routes = { '/': page('dashboard', 'Mon université'), '/actions': page('actions', 'Mes actions'), '/prospectus': page('flyers', 'Prospectus') }; routes['*'] = routes['/'];
function layout(outlet) {
  outlet.className = 'console-main'; const nav = t.nav({ 'aria-label': 'Navigation principale' });
  const paint = () => { const path = (location.hash.slice(1) || '/').split('?')[0]; nav.replaceChildren(...NAV.map(([p, l]) => t.a({ href: '#' + p, 'aria-current': p === path ? 'page' : null }, l)), t.button({ type: 'button', onclick: logout }, 'Se déconnecter')); };
  paint(); document.addEventListener('route', paint);
  return [t.a({ class: 'skip-link', href: '#main' }, 'Aller au contenu'), demoBar(), t.div({ class: 'console' }, t.aside({ class: 'sidebar' }, t.p({ class: 'brand-line' }, 'Mixte-Tech · Délégué'), nav, t.p({ class: 'me' }, app.session.user.email)), outlet)];
}
boot({ shell: 'delegue', allowed: ['delegate'], routes, layout, guard: () => null });
