import { app, isDemo, homeFor, STAFF } from './app.js';
import { t, mount, $ } from './dom.js';
import { createRouter } from './router.js';
import { createApi } from '../api/index.js';
import { toast } from './ui.js';

// Démarrage commun aux trois espaces : configuration, accès aux données, session, garde d'accès, routes.
export async function boot({ shell, allowed, routes, layout, guard }) {
  app.shell = shell;
  const root = $('#root');
  try {
    app.api = await createApi(app.cfg);
    app.session = await app.api.auth.session();
  } catch (e) { console.error(e); mount(root, t.main({ class: 'app-main' }, t.h1('Service indisponible'), t.p({ class: 'muted' }, 'Impossible de joindre le serveur. Vérifiez votre connexion puis rechargez la page.'))); return; }
  if (app.session && allowed && !allowed.includes(app.session.role) && !(shell === 'app' && location.hash.startsWith('#/mfa'))) { location.replace(homeFor(app.session.role)); return; }
  if (!app.session && shell !== 'app') { location.replace('/app/#/connexion?next=' + shell); return; }
  if (shell === 'admin') { const m = await app.api.auth.mfaState().catch(() => ({ ok: false })); if (!m.ok) { location.replace('/app/#/mfa?next=admin'); return; } }
  if (shell !== 'app') {   // déconnexion automatique après 30 minutes d'inactivité (sessions courtes des rôles administratifs)
    let idle; const arm = () => { clearTimeout(idle); idle = setTimeout(async () => { sessionStorage.setItem('mt-idle', '1'); await app.api.auth.signOut(); }, 30 * 60e3); };
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach((e) => addEventListener(e, arm, { passive: true })); arm();
  }
  const outlet = t.main({ id: 'main', tabindex: '-1' });
  mount(root, ...layout(outlet));
  const router = createRouter({ routes, outlet, guard: (p, r, q) => guard(p, r, q) });
  app.api.auth.onChange(async (event) => {
    if (event === 'SIGNED_OUT') { app.session = null; if (shell !== 'app') location.replace('/app/#/connexion'); else location.hash = '/connexion'; }
    if (event === 'PASSWORD_RECOVERY') location.hash = '/nouveau-mot-de-passe';
    if (event === 'SIGNED_IN' && !app.session) { app.session = await app.api.auth.session(); router.refresh(); }
  });
  document.addEventListener('route', () => { $('#menu-panel')?.setAttribute('hidden', ''); $('#menu-btn')?.setAttribute('aria-expanded', 'false'); });
  window.addEventListener('online', () => toast('Connexion rétablie.', 'ok'));
  window.addEventListener('offline', () => toast('Vous êtes hors ligne.', 'error'));
  await router.start();
  return { router, outlet };
}
export const demoBar = () => (isDemo() ? t.div({ class: 'demo-bar', role: 'note' }, 'Mode démonstration : les données restent dans ce navigateur.',
  t.button({ class: 'link-btn', onclick: () => app.api.demoReset() }, 'Réinitialiser')) : null);
export const logout = async () => { await app.api.auth.signOut(); };
export const isStaff = (role) => STAFF.includes(role);
