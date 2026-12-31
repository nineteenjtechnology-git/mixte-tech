import { t, mount } from './dom.js';
import { explain } from './errors.js';

export function toast(msg, kind = '') {
  let host = document.getElementById('toasts');
  if (!host) { host = t.div({ id: 'toasts', class: 'toasts', 'aria-live': 'polite' }); document.body.append(host); }
  const n = t.div({ class: 'toast' + (kind ? ' toast--' + kind : ''), role: kind === 'error' ? 'alert' : 'status' }, msg);
  host.replaceChildren(n);   // un seul message à la fois setTimeout(() => n.remove(), 4800);
}
// À lever depuis onSubmit quand les erreurs sont déjà affichées dans les champs.
export const invalid = () => Object.assign(new Error('validation'), { silent: true });
export const setBusy = (btn, on) => { if (!btn) return; btn.disabled = on; if (on) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy'); };
// Exécute une action asynchrone en protégeant le bouton (pas de double envoi) et en montrant l'erreur.
export async function run(btn, fn, { error } = {}) {
  setBusy(btn, true);
  try { return await fn(); } catch (e) { (error ? error(explain(e), e) : toast(explain(e), 'error')); return undefined; } finally { setBusy(btn, false); }
}
export function openDialog(node, { wide } = {}) {
  const dlg = t.dialog({ class: 'dialog' + (wide ? ' dialog--wide' : ''), 'aria-labelledby': 'dlg-title' }, t.div({ class: 'dialog__in' }, node));
  dlg.addEventListener('close', () => dlg.remove());
  document.body.append(dlg); dlg.showModal(); return dlg;
}
export function confirmDialog({ title, body, confirm = 'Confirmer', cancel = 'Annuler', danger = false }) {
  return new Promise((resolve) => {
    const form = t.form({ method: 'dialog' }, t.h2({ id: 'dlg-title' }, title), typeof body === 'string' ? t.p(body) : body,
      t.div({ class: 'dialog__foot' }, t.button({ class: 'btn btn--sm btn--ghost', value: 'cancel' }, cancel),
        t.button({ class: 'btn btn--sm' + (danger ? ' btn--danger' : ''), value: 'ok', autofocus: true }, confirm)));
    const dlg = openDialog(form);
    dlg.addEventListener('close', () => resolve(dlg.returnValue === 'ok'));
  });
}
// Fenêtre de formulaire : reste ouverte tant que l'envoi échoue, affiche l'erreur dans la fenêtre.
export function formDialog({ title, body, submit = 'Enregistrer', onSubmit }) {
  return new Promise((resolve) => {
    const err = t.div({ class: 'field-error', role: 'alert', hidden: true });
    const ok = t.button({ class: 'btn btn--sm', type: 'submit' }, submit);
    const form = t.form({ novalidate: true }, t.h2({ id: 'dlg-title' }, title), body, err,
      t.div({ class: 'dialog__foot' }, t.button({ class: 'btn btn--sm btn--ghost', type: 'button', onclick: () => dlg.close('cancel') }, 'Annuler'), ok));
    const dlg = openDialog(form);
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); err.hidden = true; setBusy(ok, true);
      try { const res = await onSubmit(new FormData(form), form); resolve(res ?? true); dlg.close('ok'); }
      catch (ex) { if (!ex?.silent) { err.textContent = explain(ex); err.hidden = false; err.scrollIntoView({ block: 'nearest' }); } setBusy(ok, false); }
    });
    dlg.addEventListener('close', () => resolve(null));
  });
}
// Champ de formulaire accessible : étiquette, aide, message d'erreur annoncé.
export function field({ name, label, type = 'text', value = '', required, hint, options, placeholder, autocomplete, inputmode, maxlength, min, max, rows, optional, id = 'f-' + name, step }) {
  let control;
  if (options) control = t.select({ class: 'select', id, name, required }, ...options.map(([v, l]) => t.option({ value: v, selected: String(v) === String(value) }, l)));
  else if (type === 'textarea') control = t.textarea({ class: 'textarea', id, name, required, rows, maxlength, placeholder }, value);
  else control = t.input({ class: 'input', id, name, type, value, required, placeholder, autocomplete, inputmode, maxlength, min, max, step });
  const err = t.div({ class: 'field-error', id: id + '-err', role: 'alert', hidden: true });
  const root = t.div({ class: 'field' }, t.label({ for: id }, label, optional ? t.span({ class: 'opt' }, ' (facultatif)') : null), control,
    hint ? t.p({ class: 'hint', id: id + '-hint' }, hint) : null, err);
  control.setAttribute('aria-describedby', [hint ? id + '-hint' : '', id + '-err'].filter(Boolean).join(' '));
  return { root, control, get value() { return control.value; },
    setError(msg) { err.textContent = msg || ''; err.hidden = !msg; control.setAttribute('aria-invalid', msg ? 'true' : 'false'); } };
}
// Groupe de choix (cartes à cocher) : radio ou case.
export function choices({ name, legend, items, value, type = 'radio', cols2, box, optionalLabel }) {
  const err = t.div({ class: 'field-error', role: 'alert', hidden: true });
  const root = t.fieldset({ class: 'field', style: { border: 0, padding: 0, margin: '1.1rem 0 0', minWidth: 0 } },
    legend ? t.legend({ class: 'label' }, legend, optionalLabel ? t.span({ class: 'opt' }, ' ' + optionalLabel) : null) : null,
    t.div({ class: 'choices' + (cols2 ? ' choices--2' : '') }, ...items.map((it) => t.label({ class: 'choice' + (box ? ' choice--box' : '') },
      t.input({ type, name, value: it.value, checked: Array.isArray(value) ? value.includes(it.value) : value === it.value }),
      t.span(it.label)))), err);
  return { root, get value() { return root.querySelector('input:checked')?.value ?? ''; }, setError(m) { err.textContent = m || ''; err.hidden = !m; } };
}
export function validate(rules) {
  let first = null;
  for (const [f, check] of rules) { const msg = check(f.value); f.setError(msg); if (msg && !first) first = f; }
  first?.control?.focus?.();
  return !first;
}
export const skeleton = (n = 3) => t.div({ class: 'stack', 'aria-busy': 'true', 'aria-label': 'Chargement' }, ...Array.from({ length: n }, (_, i) => t.div({ class: 'skeleton', style: { height: i === 0 ? '2.4rem' : '4.2rem', width: i === 0 ? '60%' : '100%' } })));
export function errorState(message, retry) {
  return t.div({ class: 'card stack' }, t.h2('Oups'), t.p({ class: 'muted' }, message), retry ? t.button({ class: 'btn btn--sm', onclick: retry }, 'Réessayer') : null);
}
export { mount };
