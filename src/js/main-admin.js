import { app, STAFF, ROLE_LABEL } from './core/app.js';
import { t, $ } from './core/dom.js';
import { boot, demoBar, logout } from './core/boot.js';

const ALL = STAFF;
const REG = ['registration_manager', 'admin', 'super_admin']; const ACT = ['activity_manager', 'admin', 'super_admin'];
const NAV = [['/', 'Tableau de bord', ALL], ['/inscriptions', 'Inscriptions', REG], ['/equipes', 'Équipes', [...REG, 'auditor']], ['/documents', 'Documents', REG], ['/rattrapages', 'Rattrapages', REG],
  ['/questions', 'Banque de questions', ACT], ['/activites', 'Activités', [...ACT, 'registration_manager', 'auditor']], ['/resultats', 'Résultats', [...ACT, 'registration_manager', 'auditor']],
  ['/annonces', 'Annonces', ['content_manager', 'registration_manager', 'auditor', 'admin', 'super_admin']], ['/journal', 'Journal d’audit', ['auditor', 'admin', 'super_admin']],
  ['/caravane', 'Caravane', ['admin', 'super_admin']], ['/parametres', 'Paramètres', ['admin', 'super_admin']], ['/acces', 'Accès et rôles', ['super_admin']]];
const page = (file, name, title) => ({ title, load: () => import(`./admin/${file}.js`).then((x) => x[name]) });
const routes = {
  '/': page('people', 'dashboard', 'Tableau de bord'), '/inscriptions': page('people', 'registrations', 'Inscriptions'), '/equipes': page('people', 'teams', 'Équipes'),
  '/documents': page('papers', 'documents', 'Documents'), '/rattrapages': page('papers', 'makeups', 'Rattrapages'),
  '/questions': page('content', 'questions', 'Banque de questions'), '/questions/:id': page('content', 'question', 'Question'), '/activites': page('content', 'activities', 'Activités'),
  '/resultats': page('people', 'results', 'Résultats'), '/annonces': page('content', 'announcements', 'Annonces'), '/journal': page('content', 'audit', 'Journal d’audit'),
  '/caravane': page('content', 'caravan', 'Caravane'), '/parametres': page('settings', 'settings', 'Paramètres'), '/acces': page('content', 'access', 'Accès et rôles'),
};
routes['*'] = routes['/'];
const allowedFor = (path) => { const base = '/' + (path.split('/')[1] || ''); const item = NAV.find(([p]) => p === base); return !item || item[2].includes(app.session.role); };
const guard = (path) => (allowedFor(path) ? null : '/');
function layout(outlet) {
  outlet.className = 'console-main'; const logo = $('#root').dataset.logo;
  const nav = t.nav({ 'aria-label': 'Navigation principale' });
  const paint = () => { const path = '/' + ((location.hash.slice(1) || '/').split('?')[0].split('/')[1] || '');
    nav.replaceChildren(...NAV.filter(([, , r]) => r.includes(app.session.role)).map(([p, l]) => t.a({ href: '#' + p, 'aria-current': p === path ? 'page' : null }, l)), t.button({ type: 'button', onclick: logout }, 'Se déconnecter')); };
  paint(); document.addEventListener('route', paint);
  const side = t.aside({ class: 'sidebar' }, t.p({ class: 'brand-line' }, 'Mixte-Tech · Admin'), nav, t.p({ class: 'me' }, app.session.user.email, t.br(), ROLE_LABEL[app.session.role]));
  return [t.a({ class: 'skip-link', href: '#main' }, 'Aller au contenu'), demoBar(), t.div({ class: 'console' }, side, outlet)];
}
boot({ shell: 'admin', allowed: ALL, routes, layout, guard });
