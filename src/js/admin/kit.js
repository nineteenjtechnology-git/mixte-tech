// Outils d'interface communs aux consoles (administration et délégué).
import { t } from '../core/dom.js';
import { app, ROLE_LABEL } from '../core/app.js';

export const head = (title, ...right) => t.div({ class: 'row-actions', style: { margin: 0, justifyContent: 'space-between', alignItems: 'center' } }, t.h1(title), ...right);
export const stat = (label, value, green, wide) => t.div({ class: `stat${green ? ' stat--green' : ''}${wide ? ' stat--wide' : ''}` }, t.span(label), t.b(value ?? '[ ]'));
export const panel = (title, ...kids) => t.section({ class: 'panel' }, title ? t.h2(title) : null, ...kids);
export const badge = (text, cls = '') => t.span({ class: `badge badge--sm ${cls}`.trim() }, text);
export function table(cols, rows, { empty = 'Aucun élément.', soft } = {}) {
  if (!rows.length) return t.p({ class: 'table-empty' }, empty);
  return t.div({ class: 'table-wrap' }, t.table({ class: 'table' + (soft ? ' table--soft' : '') }, t.thead(t.tr(...cols.map((c) => t.th({ scope: 'col' }, c.h)))),
    t.tbody(...rows.map((r) => t.tr(...cols.map((c) => t.td({ class: c.cls || null }, c.cell(r))))))));
}
export function pager({ page, size, total, onChange }) {
  const pages = Math.max(1, Math.ceil(total / size));
  return t.div({ class: 'pager' }, t.span(`${total} résultat${total > 1 ? 's' : ''} · page ${page + 1} sur ${pages}`), t.div({ class: 'row-actions', style: { margin: 0 } },
    t.button({ class: 'btn btn--sm btn--ghost', disabled: page === 0, onclick: () => onChange(page - 1) }, 'Précédent'), t.button({ class: 'btn btn--sm btn--ghost', disabled: page + 1 >= pages, onclick: () => onChange(page + 1) }, 'Suivant')));
}
export const debounce = (fn, ms = 300) => { let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); }; };
export const can = (...roles) => roles.includes(app.session?.role);
export const roleLabel = (r) => ROLE_LABEL[r] || r;
export const select = (name, label, options, value = '', attrs = {}) => t.div({ class: 'field' }, t.label({ for: 'f-' + name }, label), t.select({ class: 'select', id: 'f-' + name, name, ...attrs }, ...options.map(([v, l]) => t.option({ value: v, selected: String(v) === String(value) }, l))));
export const GENDER = { F: 'Fille', M: 'Garçon' };
export const CATEGORY = { logic: 'Logique', digital: 'Culture numérique', general: 'Culture générale' };
export const QSTATUS = { draft: ['Brouillon', 'badge--amber'], to_review: ['À relire', 'badge--amber'], approved: ['Approuvée', 'badge--green'], archived: ['Archivée', ''] };
export const DOCKIND = { school_proof: 'Justificatif de scolarité', parental_authorization: 'Autorisation parentale', id_or_cmu: 'CNI ou carte CMU' };
