import { app, isDemo, homeFor } from '../core/app.js';
import { t, star } from '../core/dom.js';
import { field, run, toast, validate } from '../core/ui.js';
import { captcha, inAppBrowser } from './captcha.js';
import { passwordError } from '../api/rules.js';
import { explain } from '../core/errors.js';
import { DEMO_PASSWORD } from '../api/demo-info.js';

const emailRule = (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ? null : 'Saisissez une adresse e-mail valable.');
const alertBox = () => t.div({ class: 'field-error', role: 'alert', hidden: true });
const showAlert = (box, msg) => { box.textContent = msg; box.hidden = !msg; if (msg) { box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake'); } };
const afterLogin = async (go, query) => {
  app.session = await app.api.auth.session();
  if (!app.session) return;
  if (app.session.role !== 'participant') { location.href = homeFor(app.session.role); return; }
  go(query?.next && query.next.startsWith('/') ? query.next : '/');
};
function googleBlock(go, query) {
  if (!app.cfg.googleAuth) return null;
  if (inAppBrowser()) return t.p({ class: 'hint center' }, 'Google est bloqué dans ce navigateur intégré. Utilisez l’e-mail, ou ouvrez ce lien dans votre navigateur.');
  const btn = t.button({ class: 'btn btn--ghost btn--block', type: 'button', onclick: () => run(btn, async () => { await app.api.auth.signInGoogle(); if (isDemo()) await afterLogin(go, query); }) }, 'Continuer avec Google');
  return t.div({ class: 'stack', style: { '--gap': '.9rem', marginTop: '1.1rem' } }, t.p({ class: 'muted center' }, 'ou'), btn);
}

export async function login({ go, query }) {
  const cap = captcha(); const idle = sessionStorage.getItem('mt-idle') ? (sessionStorage.removeItem('mt-idle'), t.div({ class: 'alert alert--warn', role: 'status', style: { marginTop: '1rem' } }, 'Vous avez été déconnecté après 30 minutes d’inactivité.')) : null;
  const email = field({ name: 'email', label: 'Adresse e-mail', type: 'email', autocomplete: 'email', inputmode: 'email', required: true });
  const pass = field({ name: 'password', label: 'Mot de passe', type: 'password', autocomplete: 'current-password', required: true });
  const err = alertBox(); const btn = t.button({ class: 'btn btn--block', type: 'submit' }, 'Me connecter');
  const form = t.form({ novalidate: true, class: 'stack', style: { '--gap': '0' }, onsubmit: async (e) => {
    e.preventDefault(); showAlert(err, '');
    if (!validate([[email, emailRule], [pass, (v) => (v ? null : 'Saisissez votre mot de passe.')]])) return;
    if (app.cfg.turnstileSiteKey && !cap.token()) return showAlert(err, 'Terminez la vérification anti-robots.');
    await run(btn, async () => { await app.api.auth.signIn({ email: email.value.trim(), password: pass.value, captcha: cap.token() }); await afterLogin(go, query); }, { error: (m) => { showAlert(err, m); cap.reset(); } });
  } }, email.root, pass.root,
    t.p({ style: { marginTop: '.6rem' } }, t.a({ href: '#/mot-de-passe-oublie' }, 'Mot de passe oublié ?')), cap.node ? t.div({ style: { marginTop: '1rem' } }, cap.node) : null, err, t.div({ style: { marginTop: '1.1rem' } }, btn));
  return t.div({}, t.h1('Bon retour !'), idle, form, googleBlock(go, query),
    t.p({ class: 'center', style: { marginTop: '1.25rem' } }, 'Pas encore de compte ? ', t.a({ href: '#/inscription' }, 'S’inscrire')),
    isDemo() ? demoAccess(go, query) : null);
}
function demoAccess(go, query) {
  const who = [['awa.kone@demo.mixte-tech', 'Participante (équipe formée)'], ['delegue@demo.mixte-tech', 'Délégué'], ['admin@demo.mixte-tech', 'Super administratrice'], ['activites@demo.mixte-tech', 'Responsable des activités'], ['inscriptions@demo.mixte-tech', 'Responsable des inscriptions']];
  return t.div({ class: 'card card--tint stack', style: { marginTop: '1.75rem', '--gap': '.6rem' } }, t.h2({ style: { fontSize: '1.2rem' } }, 'Accès rapide (démonstration)'),
    t.p({ class: 'muted', style: { fontSize: '1rem' } }, `Mot de passe de tous les comptes : ${DEMO_PASSWORD}`),
    ...who.map(([mail, label]) => t.button({ class: 'btn btn--sm btn--ghost btn--block', type: 'button', onclick: async () => { await app.api.auth.demoLogin(mail); await afterLogin(go, query); } }, label)));
}

export async function signup({ go }) {
  const email = field({ name: 'email', label: 'Adresse e-mail', type: 'email', placeholder: 'prenom@exemple.com', autocomplete: 'email', inputmode: 'email', required: true });
  const pass = field({ name: 'password', label: 'Mot de passe', type: 'password', autocomplete: 'new-password', hint: '10 caractères minimum.', required: true });
  const cap = captcha(); const err = alertBox(); const btn = t.button({ class: 'btn btn--block', type: 'submit' }, 'Créer mon compte');
  const form = t.form({ novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); showAlert(err, '');
    if (!validate([[email, emailRule], [pass, passwordError]])) return;
    if (app.cfg.turnstileSiteKey && !cap.token()) return showAlert(err, 'Terminez la vérification anti-robots.');
    await run(btn, async () => {
      const r = await app.api.auth.signUp({ email: email.value.trim(), password: pass.value, captcha: cap.token() });
      sessionStorage.setItem('mt-pending-email', email.value.trim());
      if (r.needsVerification) go('/verification'); else { app.session = await app.api.auth.session(); go('/'); }
    }, { error: (m) => { showAlert(err, m); cap.reset(); } });
  } }, email.root, pass.root, cap.node ? t.div({ style: { marginTop: '1.1rem' } }, cap.node) : null, err, t.div({ style: { marginTop: '1.1rem' } }, btn));
  return t.div({}, t.p({ class: 'step' }, 'Étape 1 sur 3 · Compte'), t.div({ class: 'progress', style: { '--p': '33%' }, role: 'progressbar', 'aria-valuenow': 1, 'aria-valuemin': 1, 'aria-valuemax': 3, 'aria-label': 'Étape 1 sur 3' }, t.i()),
    t.h1({ style: { marginTop: '1.25rem' } }, 'Créer mon compte'), form, googleBlock(go, {}),
    t.p({ class: 'center', style: { marginTop: '1.25rem' } }, 'J’ai déjà un compte · ', t.a({ href: '#/connexion' }, 'Me connecter')));
}

export async function verify({ go }) {
  const mail = sessionStorage.getItem('mt-pending-email') || 'votre adresse';
  const msg = t.div({ class: 'alert', role: 'status', hidden: true });
  const done = t.button({ class: 'btn btn--block', type: 'button', onclick: () => run(done, async () => {
    const s = await app.api.auth.refresh();
    if (s) { app.session = s; go('/'); } else { msg.hidden = false; msg.textContent = 'Votre e-mail n’est pas encore confirmé. Ouvrez le lien reçu, ou connectez-vous si vous l’avez déjà fait.'; }
  }) }, 'J’ai cliqué sur le lien');
  let left = 0; let timer;
  const again = t.button({ class: 'btn btn--block btn--ghost', type: 'button', onclick: () => run(again, async () => {
    await app.api.auth.resend(mail); toast('E-mail renvoyé. Pensez à vérifier vos courriers indésirables.', 'ok'); left = 60;
    timer = setInterval(() => { left -= 1; paint(); if (left <= 0) clearInterval(timer); }, 1000); paint();
  }) }, 'Renvoyer l’e-mail');
  const paint = () => { again.textContent = left > 0 ? `Renvoyer l’e-mail (${left} s)` : 'Renvoyer l’e-mail'; again.disabled = left > 0; };
  document.addEventListener('route', () => clearInterval(timer), { once: true });
  return t.div({ class: 'grow', style: { display: 'flex', flexDirection: 'column', flex: 1 } },
    t.div({ class: 'center', style: { flex: 1 } }, star('star-art pop'), t.h1('Vérifiez votre e-mail'),
      t.p({ class: 'muted', style: { marginTop: '1rem', fontSize: '1.1875rem' } }, 'Nous avons envoyé un lien à ', t.b({ style: { color: 'var(--ink)' } }, mail), '. Cliquez dessus pour activer votre compte.'), msg,
      isDemo() ? t.p({ style: { marginTop: '1rem' } }, t.button({ class: 'link-btn', onclick: async () => { await app.api.auth.demoVerify(mail); toast('Lien simulé : compte activé.', 'ok'); } }, 'Démonstration : simuler le lien reçu par e-mail')) : null),
    t.div({ class: 'actions-bar' }, done, again));
}

export async function forgot() {
  const email = field({ name: 'email', label: 'Adresse e-mail', type: 'email', autocomplete: 'email', inputmode: 'email', required: true }); const cap = captcha();
  const out = t.div({ class: 'alert alert--ok', role: 'status', hidden: true }, 'Si un compte existe avec cette adresse, un lien de réinitialisation vient d’être envoyé.');
  const btn = t.button({ class: 'btn btn--block', type: 'submit' }, 'Envoyer le lien');
  return t.div({}, t.p({ class: 'step' }, t.a({ href: '#/connexion' }, 'Retour à la connexion')), t.h1('Mot de passe oublié'),
    t.p({ class: 'muted', style: { marginTop: '.75rem' } }, 'Indiquez votre adresse e-mail : nous vous envoyons un lien pour choisir un nouveau mot de passe.'),
    t.form({ novalidate: true, onsubmit: async (e) => { e.preventDefault(); if (!validate([[email, emailRule]])) return;
      await run(btn, async () => { await app.api.auth.reset(email.value.trim(), cap.token()); out.hidden = false; }); } }, email.root, cap.node ? t.div({ style: { marginTop: '1rem' } }, cap.node) : null, t.div({ style: { margin: '1.1rem 0' } }, btn), out));
}

export async function newPassword({ go }) {
  const p1 = field({ name: 'p1', label: 'Nouveau mot de passe', type: 'password', autocomplete: 'new-password', hint: '10 caractères minimum.', required: true });
  const p2 = field({ name: 'p2', label: 'Confirmez le mot de passe', type: 'password', autocomplete: 'new-password', required: true });
  const err = alertBox(); const btn = t.button({ class: 'btn btn--block', type: 'submit' }, 'Enregistrer');
  return t.div({}, t.h1('Nouveau mot de passe'), t.form({ novalidate: true, onsubmit: async (e) => { e.preventDefault(); showAlert(err, '');
    if (!validate([[p1, passwordError], [p2, (v) => (v === p1.value ? null : 'Les deux mots de passe ne sont pas identiques.')]])) return;
    await run(btn, async () => { await app.api.auth.updatePassword(p1.value); toast('Mot de passe modifié.', 'ok'); app.session = await app.api.auth.session(); go('/'); }, { error: (m) => showAlert(err, m) }); } },
    p1.root, p2.root, err, t.div({ style: { marginTop: '1.1rem' } }, btn)));
}

// Double authentification des rôles administratifs : activation (code QR) à la première connexion, puis code à chaque connexion.
export async function mfa({ query }) {
  const st = await app.api.auth.mfaState();
  const next = ['admin', 'delegue'].includes(query.next) ? `/${query.next}/` : homeFor(app.session.role);
  if (st.ok) { location.href = next; return t.div(); }
  let factorId = st.verifiedFactorId; let enroll = null;
  if (!factorId) { enroll = await app.api.auth.mfaEnroll(); factorId = enroll.factorId; }
  const code = field({ name: 'code', label: 'Code à 6 chiffres', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 6, required: true }); code.control.classList.add('input--code');
  const err = alertBox(); const btn = t.button({ class: 'btn btn--block', type: 'submit' }, enroll ? 'Activer et continuer' : 'Vérifier');
  return t.div({}, t.p({ class: 'eyebrow' }, 'Sécurité du compte'), t.h1('Double authentification'),
    enroll ? t.div({ class: 'stack', style: { '--gap': '.8rem', marginTop: '1rem' } }, t.p({ class: 'muted' }, 'Les comptes de l’équipe d’organisation exigent un second facteur. Une seule fois :'),
      t.ol({ style: { paddingLeft: '1.3rem', margin: 0 } }, t.li('Installez une application d’authentification (Google Authenticator, Microsoft Authenticator, FreeOTP, Aegis…).'), t.li('Scannez ce code QR, ou saisissez la clé à la main.'), t.li('Saisissez le code à 6 chiffres qu’elle affiche.')),
      t.div({ style: { display: 'grid', placeItems: 'center' } }, t.img({ src: enroll.qr, width: 200, height: 200, alt: 'Code QR de configuration de la double authentification' })), t.p({ class: 'center' }, 'Clé : ', t.code({ style: { overflowWrap: 'anywhere' } }, enroll.secret)))
      : t.p({ class: 'muted', style: { margin: '.75rem 0' } }, 'Saisissez le code affiché par votre application d’authentification.'),
    t.form({ novalidate: true, onsubmit: async (e) => { e.preventDefault(); showAlert(err, '');
      if (!validate([[code, (v) => (/^\d{6}$/.test(v.trim()) ? null : 'Saisissez les 6 chiffres du code.')]])) return;
      await run(btn, async () => { await app.api.auth.mfaVerify(factorId, code.value.trim()); location.href = next; }, { error: (m) => showAlert(err, m) }); } }, code.root, err, t.div({ style: { marginTop: '1.1rem' } }, btn)),
    t.p({ class: 'center', style: { marginTop: '1.25rem' } }, t.button({ class: 'link-btn', type: 'button', onclick: () => app.api.auth.signOut() }, 'Se déconnecter')));
}
export { explain };
