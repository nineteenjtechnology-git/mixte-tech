import { app } from '../core/app.js';
import { t } from '../core/dom.js';
import { field, formDialog, toast, validate, invalid } from '../core/ui.js';
import { fmtShort } from '../core/format.js';
import { head, stat, panel, table } from '../admin/kit.js';
import { copyText } from '../core/dom.js';
import { qrNode, downloadQr, qrLink } from '../core/qr.js';

const actionsTable = (d, n) => panel(n ? 'Mes actions' : null, table([{ h: 'Date', cell: (r) => fmtShort(r.date) }, { h: 'Lieu', cell: (r) => r.place }, { h: 'Étudiants touchés', cell: (r) => String(r.reached) }], n ? d.actions.slice(0, n) : d.actions, { empty: 'Aucune action saisie pour le moment.' }));
async function newAction(refresh) {
  const date = field({ name: 'date', label: 'Date', type: 'date', value: new Date().toISOString().slice(0, 10), required: true });
  const place = field({ name: 'place', label: 'Lieu', maxlength: 120, required: true, placeholder: 'Amphi A, campus 1' });
  const reached = field({ name: 'reached', label: 'Étudiants touchés', type: 'number', min: 0, value: '', inputmode: 'numeric', required: true });
  const ok = await formDialog({ title: 'Saisir une action', body: t.div({}, date.root, place.root, reached.root), submit: 'Enregistrer', onSubmit: async () => {
    if (!validate([[date, (v) => (v ? null : 'Choisissez la date.')], [place, (v) => (v.trim().length >= 2 ? null : 'Indiquez le lieu.')], [reached, (v) => (v !== '' && Number(v) >= 0 ? null : 'Indiquez un nombre.')]])) throw invalid();
    await app.api.delegate.addAction({ date: date.value, place: place.value, reached: Number(reached.value) }); } });
  if (ok) { toast('Action enregistrée.', 'ok'); refresh(); }
}
async function declare(refresh, left) {
  const qty = field({ name: 'qty', label: 'Prospectus distribués', type: 'number', min: 1, max: left, inputmode: 'numeric', required: true, hint: `Stock restant : ${left}.` });
  const ok = await formDialog({ title: 'Déclarer des prospectus', body: qty.root, submit: 'Déclarer', onSubmit: async () => { if (!validate([[qty, (v) => (Number(v) > 0 ? null : 'Indiquez une quantité.')]])) throw invalid(); await app.api.delegate.declareFlyers(Number(qty.value)); } });
  if (ok) { toast('Prospectus déclarés.', 'ok'); refresh(); }
}
const qrCard = (d) => { const link = qrLink(d.ref); return panel('Mon code QR', t.p({ class: 'muted' }, `À imprimer sur vos prospectus : les inscriptions qui passent par ce code sont comptées pour vous. Inscrits via mon code : ${d.via_qr}.`),
  t.div({ style: { display: 'flex', flexWrap: 'wrap', gap: '1.25rem', alignItems: 'center', marginTop: '.8rem' } }, qrNode(link), t.div({ class: 'stack', style: { '--gap': '.6rem' } }, t.p({ style: { overflowWrap: 'anywhere' } }, link),
    t.div({ class: 'row-actions', style: { margin: 0 } }, t.button({ class: 'btn btn--sm', onclick: async () => { await copyText(link); toast('Lien copié.', 'ok'); } }, 'Copier le lien'), t.button({ class: 'btn btn--sm btn--ghost', onclick: () => downloadQr(link, 'mixte-tech-mon-code-qr.svg') }, 'Télécharger le code QR'))))); };
export async function dashboard({ refresh }) {
  const d = await app.api.delegate.dashboard();
  return t.div({}, t.h1(`Mon université : ${d.institution}`), t.div({ class: 'stats' }, stat('Inscrits de mon université', d.registered), stat('Prospectus distribués', d.distributed, true), stat('Prospectus restants', d.left, true)),
    actionsTable(d, 5), t.div({ class: 'row-actions' }, t.button({ class: 'btn', onclick: () => newAction(refresh) }, 'Saisir une action'), t.button({ class: 'btn btn--ghost', onclick: () => declare(refresh, d.left) }, 'Déclarer des prospectus')),
    t.p({ class: 'hint', style: { marginTop: '1rem' } }, 'Vous ne voyez que des totaux : aucun nom, aucune note.'), qrCard(d));
}
export async function actions({ refresh }) { const d = await app.api.delegate.dashboard(); return t.div({}, head('Mes actions', t.button({ class: 'btn', onclick: () => newAction(refresh) }, 'Saisir une action')), actionsTable(d)); }
export async function flyers({ refresh }) {
  const d = await app.api.delegate.dashboard();
  return t.div({}, head('Prospectus', t.button({ class: 'btn', onclick: () => declare(refresh, d.left) }, 'Déclarer des prospectus')), t.div({ class: 'stats' }, stat('Reçus', d.allocated), stat('Distribués', d.distributed, true), stat('Restants', d.left, true)),
    t.p({ class: 'hint', style: { marginTop: '1rem' } }, 'Le stock est attribué par l’organisation. Déclarez ce que vous distribuez au fur et à mesure.'));
}
