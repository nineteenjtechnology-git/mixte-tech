import { app } from '../core/app.js';
import { t } from '../core/dom.js';
import { field, formDialog, toast, run, confirmDialog } from '../core/ui.js';
import { explain } from '../core/errors.js';
import { fmtShort } from '../core/format.js';
import { head, panel, table, badge, can, select, DOCKIND } from './kit.js';

async function openDoc(id) {
  const w = window.open('about:blank', '_blank');
  try { const url = await app.api.admin.openDocument(id); if (w) { w.opener = null; w.location.href = url; } else window.location.assign(url); } catch (e) { w?.close(); toast(explain(e), 'error'); }
}
export async function documents({ refresh }) {
  const [rows, due] = await Promise.all([app.api.admin.documents(), can('admin', 'super_admin') ? app.api.admin.dueDocuments() : []]);
  const actions = (d) => t.div({ class: 'actions' }, t.button({ class: 'btn btn--sm', onclick: () => openDoc(d.id) }, 'Ouvrir'),
    t.button({ class: 'btn btn--sm btn--success', onclick: async function () { await run(this, async () => { await app.api.admin.reviewDocument(d.id, 'validated'); toast('Document validé.', 'ok'); refresh(); }); } }, 'Valider'),
    t.button({ class: 'btn btn--sm btn--ghost', onclick: async () => { const reason = field({ name: 'reason', label: 'Motif du refus (transmis à la personne)', type: 'textarea', rows: 3, required: true });
      const ok = await formDialog({ title: 'Refuser le document', submit: 'Refuser', body: reason.root, onSubmit: async (fd) => { await app.api.admin.reviewDocument(d.id, 'refused', fd.get('reason')); } }); if (ok) { toast('Document refusé, la personne est prévenue.', 'ok'); refresh(); } } }, 'Refuser'));
  return t.div({}, t.h1('Documents à vérifier'), panel(null, table([{ h: 'Équipe', cell: (d) => d.team_name || '' }, { h: 'Personne', cell: (d) => d.person }, { h: 'Document', cell: (d) => DOCKIND[d.kind] }, { h: 'Déposé le', cell: (d) => fmtShort(d.uploaded_at) }, { h: 'Action', cell: actions }], rows, { empty: 'Aucun document à vérifier.' })),
    t.p({ class: 'hint', style: { marginTop: '1rem' } }, 'Chaque ouverture d’un document est inscrite dans le journal d’audit. Un lien d’accès expire après quelques minutes.'),
    due.length ? panel('Documents échus', t.p(`${due.length} document${due.length > 1 ? 's ont' : ' a'} atteint la fin de la période de conservation.`), t.div({ class: 'row-actions' }, t.button({ class: 'btn btn--danger', onclick: async function () {
      if (await confirmDialog({ title: 'Supprimer les documents échus ?', body: 'Les fichiers et leurs fiches sont supprimés définitivement. L’opération est tracée.', confirm: 'Supprimer', danger: true })) await run(this, async () => { const n = await app.api.admin.purgeDocuments(); toast(`${n} document(s) supprimé(s).`, 'ok'); refresh(); }); } }, 'Supprimer les documents échus'))) : null);
}
export async function makeups({ refresh }) {
  const acts = (await app.api.admin.activities()).filter((a) => a.status !== 'draft');
  if (!acts.length) return t.div({}, t.h1('Rattrapages'), panel(null, t.p({ class: 'table-empty' }, 'Aucune activité publiée.')));
  const act = acts[0]; const rows = await app.api.admin.makeups(act.id);
  const grant = (m) => m.granted ? badge('Accordé', 'badge--green') : t.button({ class: 'btn btn--sm', onclick: async () => {
    const reason = field({ name: 'reason', label: 'Motif valable (obligatoire, tracé)', type: 'textarea', rows: 3, required: true, hint: 'Par exemple : certificat médical, panne de courant constatée.' });
    const ok = await formDialog({ title: `Rattrapage pour ${m.name}`, submit: 'Accorder', body: reason.root, onSubmit: async (fd) => { await app.api.admin.grantMakeup(act.id, m.user_id, fd.get('reason')); } }); if (ok) { toast('Rattrapage accordé. La personne est prévenue.', 'ok'); refresh(); } } }, 'Accorder');
  return t.div({}, t.h1('Rattrapages'), t.p({ class: 'muted', style: { marginTop: '.5rem' } }, `Personnes inscrites en équipe qui n’ont pas passé « ${act.title} » à la session principale. Seule la personne autorisée accède à la session de rattrapage.`),
    panel(null, table([{ h: 'Personne', cell: (m) => m.name }, { h: 'Équipe', cell: (m) => m.team }, { h: 'E-mail', cell: (m) => m.email }, { h: 'Action', cell: grant }], rows, { empty: 'Personne à traiter pour le moment (la liste apparaît après la fin de la session principale).' })));
}
