import { t, mount } from './dom.js';
import { skeleton, errorState } from './ui.js';
import { explain } from './errors.js';

const compile = (path) => { const keys = []; const re = new RegExp('^' + path.replace(/:([a-z]+)/g, (_, k) => (keys.push(k), '([^/]+)')) + '/?$'); return { re, keys }; };

export function createRouter({ routes, outlet, guard, title = 'Mixte-Tech' }) {
  const table = Object.entries(routes).filter(([p]) => p !== '*').map(([path, def]) => ({ path, def, ...compile(path) }));
  let token = 0;
  const parse = () => { const [p, qs] = (location.hash.slice(1) || '/').split('?'); return { path: p || '/', query: Object.fromEntries(new URLSearchParams(qs || '')) }; };
  async function render() {
    const my = ++token; const { path, query } = parse();
    const hit = table.map((r) => { const m = r.re.exec(path); return m ? { r, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) } : null; }).find(Boolean);
    const route = hit?.r.def || routes['*'];
    const to = guard?.(path, route, query);
    if (to) { if (to.startsWith('/') && !to.startsWith('//') && !/^\/(app|admin|delegue)\//.test(to)) { history.replaceState(null, '', '#' + to); return render(); } location.replace(to); return; }
    const slow = setTimeout(() => my === token && mount(outlet, skeleton()), 140);
    try {
      const page = await route.load();
      const node = await page({ params: hit?.params || {}, query, go, refresh: render, path });
      clearTimeout(slow); if (my !== token) return;
      mount(outlet, node);
      document.title = (route.title ? route.title + ' | ' : '') + title;
      window.scrollTo({ top: 0 });
      const h1 = outlet.querySelector('h1'); if (h1) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
      document.dispatchEvent(new CustomEvent('route', { detail: { path } }));
    } catch (e) { clearTimeout(slow); if (my === token) mount(outlet, errorState(explain(e), render)); console.error(e); }
  }
  addEventListener('hashchange', render);
  return { start: render, refresh: render };
}
export const go = (path) => { if (location.hash === '#' + path) dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = path; };
