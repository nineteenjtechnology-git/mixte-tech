import { app, isDemo } from '../core/app.js';
import { t } from '../core/dom.js';

// Vérification anti-robots : Cloudflare Turnstile (gratuit). Sans clé, rien n'est affiché (sauf une maquette en démonstration).
let loading;
const loadScript = () => (loading ||= new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'; s.async = true; s.onload = res; s.onerror = rej; document.head.append(s);
}));
export function captcha() {
  const key = app.cfg.turnstileSiteKey; let token = ''; let widget = null;
  if (!key) return { node: isDemo() ? t.div({ class: 'captcha-placeholder', role: 'note' }, '[Vérification anti-robots, activée en production]') : null, token: () => '', reset() {} };
  const node = t.div({ class: 'field', 'aria-label': 'Vérification anti-robots' });
  loadScript().then(() => { widget = window.turnstile.render(node, { sitekey: key, language: 'fr', callback: (v) => { token = v; }, 'expired-callback': () => { token = ''; }, 'error-callback': () => { token = ''; } }); }).catch(() => {});
  return { node, token: () => token, reset() { token = ''; if (widget != null) window.turnstile.reset(widget); } };
}
export const inAppBrowser = () => /FBAN|FBAV|Instagram|WhatsApp|Line\/|Snapchat|TikTok|MicroMessenger|; wv\)|Twitter/i.test(navigator.userAgent);
