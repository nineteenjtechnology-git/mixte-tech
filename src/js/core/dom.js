// Construction du DOM sans innerHTML : tout texte venant des utilisateurs reste du texte.
const NB = '\u00a0';
// Typographie française : espace insécable avant : ; ! ? » % et après «.
export const fr = (s) => (typeof s === 'string' ? s.replace(/ +([:;!?»%])/g, NB + '$1').replace(/(«) +/g, '$1' + NB) : s);
const SVG_TAGS = new Set(['svg', 'path', 'circle', 'rect', 'g', 'line', 'polygon', 'polyline']);
const ATTR_ONLY = /^(aria-|data-|role$|for$|list$|form$|inputmode$|enterkeyhint$|autocomplete$)/;
const isProps = (x) => x != null && typeof x === 'object' && !(x instanceof Node) && !Array.isArray(x);

function add(parent, kids) {
  for (const k of kids) {
    if (k == null || k === false) continue;
    if (Array.isArray(k)) add(parent, k);
    else parent.append(k instanceof Node ? k : document.createTextNode(fr(String(k))));
  }
}
export function h(tag, props, ...kids) {
  const svg = SVG_TAGS.has(tag);
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'object') { for (const [p, val] of Object.entries(v)) { if (p.startsWith('--')) el.style.setProperty(p, val); else el.style[p] = val; } }
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (svg || ATTR_ONLY.test(k)) el.setAttribute(k, v === true ? '' : v);
    else if (k in el) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  add(el, kids);
  return el;
}
// t.div({ class: 'x' }, 'texte') ou t.p('texte')
export const t = new Proxy({}, { get: (_, tag) => (a, ...rest) => (isProps(a) ? h(tag, a, ...rest) : h(tag, null, a, ...rest)) });
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const mount = (root, ...nodes) => root.replaceChildren(...nodes.flat().filter(Boolean));

const ICONS = {
  check: 'M4 12.5l5 5L20 6.5', menu: 'M4 7h16M4 12h16M4 17h16', x: 'M6 6l12 12M18 6L6 18',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1', alert: 'M12 9v4M12 17h.01M12 3l10 18H2z',
  upload: 'M12 16V4m0 0L7 9m5-5l5 5M4 20h16', file: 'M7 3h7l5 5v13H7zM14 3v5h5', lock: 'M7 11V8a5 5 0 0 1 10 0v3M5 11h14v10H5z',
};
export const icon = (name, size = 22) => h('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
  'stroke-width': 2.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' }, h('path', { d: ICONS[name] }));
export const star = (cls = '') => h('svg', { class: cls, viewBox: '0 0 100 100', 'aria-hidden': 'true', focusable: 'false' },
  h('polygon', { points: '50,6 62,35 94,38 70,59 78,91 50,74 22,91 30,59 6,38 38,35', fill: '#ffd43b', stroke: '#1a1a2e', 'stroke-width': 6, 'stroke-linejoin': 'round' }));
export function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const ta = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } });
  document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove(); return Promise.resolve();
}
