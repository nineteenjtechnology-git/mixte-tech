import { app } from '../core/app.js';
import { t } from '../core/dom.js';
import { field, formDialog, toast, openDialog, run, choices, validate, invalid } from '../core/ui.js';
import { explain } from '../core/errors.js';
import { fmtShort } from '../core/format.js';
import { head, stat, panel, table, badge, pager, debounce, can, select, GENDER, DOCKIND } from './kit.js';

const TSTATUS = { draft: 'Brouillon', complete: 'Complète', submitted: 'Soumise' };
const decisionBadge = (d) => (d === 'selected' ? badge('Validée', 'badge--green') : d === 'not_selected' ? badge('Refusée', 'badge--red') : badge('À décider', 'badge--amber'));
const checksBadge = (r) => (r.eligibility_ok == null ? badge('Vérifications à faire', 'badge--amber') : r.eligibility_ok && r.charter_ok && r.fraud_ok ? badge('Vérifications réussies', 'badge--green') : badge('Vérification échouée', 'badge--red'));
const compo = (x) => `${x.members} sur 4 · ${x.girls}F + ${x.boys}G`;

async function openDoc(id) {
  const w = window.open('about:blank', '_blank');
  try { const url = await app.api.admin.openDocument(id); if (w) { w.opener = null; w.location.href = url; } else window.location.assign(url); }
  catch (e) { w?.close(); toast(explain(e), 'error'); }
}
// Fenêtre d'examen d'une équipe : membres, documents, décision de sélection, dérogation de composition.
export async function examineTeam(teamId, refresh) {
  const row = (await app.api.admin.teams()).find((x) => x.id === teamId); if (!row) return;
  const canDocs = can('registration_manager', 'admin', 'super_admin'); const canDecide = can('admin', 'super_admin');
  const [members, docs] = await Promise.all([app.api.admin.teamMembers(teamId), canDocs ? app.api.admin.teamDocuments(teamId) : []]);
  const dlg = openDialog(t.div({ class: 'stack', style: { '--gap': '1rem' } }, t.h2({ id: 'dlg-title' }, `Examiner l’équipe « ${row.name} »`),
    t.div({ class: 'badges' }, badge(TSTATUS[row.status]), badge(compo(row)), checksBadge(row), decisionBadge(row.decision)),
    table([{ h: 'Nom', cell: (m) => `${m.last_name} ${m.first_names}` }, { h: 'Genre', cell: (m) => GENDER[m.gender] }, { h: 'Université', cell: (m) => m.institution || '' },
      { h: 'Contact', cell: (m) => t.span(m.email, t.br(), m.phone || '') }, { h: 'Mineur(e)', cell: (m) => (m.is_minor ? 'Oui' : 'Non') }], members, { soft: true }),
    docs.length ? table([{ h: 'Personne', cell: (d) => d.person }, { h: 'Document', cell: (d) => DOCKIND[d.kind] }, { h: 'Statut', cell: (d) => d.status },
      { h: '', cell: (d) => t.button({ class: 'btn btn--sm', onclick: () => openDoc(d.doc_id) }, 'Ouvrir') }], docs, { soft: true }) : null,
    t.div({ class: 'dialog__foot', style: { justifyContent: 'space-between' } }, t.div({ class: 'row-actions', style: { margin: 0 } },
      canDocs ? t.button({ class: 'btn btn--sm', onclick: async () => { dlg.close(); await verify(row, refresh); } }, 'Vérifications') : null,
      canDecide ? t.button({ class: 'btn btn--sm btn--success', onclick: async () => { dlg.close(); await decide(row, refresh); } }, 'Décision') : null,
      canDecide ? t.button({ class: 'btn btn--sm btn--ghost', onclick: async () => { dlg.close(); await exception(row, members, refresh); } }, 'Dérogation de composition') : null),
      t.button({ class: 'btn btn--sm btn--ghost', onclick: () => dlg.close() }, 'Fermer'))), { wide: true });
}
async function verify(row, refresh) {
  const mk = (n, label, v) => t.label({ class: 'choice choice--box', style: { marginTop: '.6rem' } }, t.input({ type: 'checkbox', name: n, checked: !!v }), t.span(label));
  const note = field({ name: 'note', label: 'Note interne', type: 'textarea', rows: 2, optional: true, value: row.note || '' });
  const ok = await formDialog({ title: `Vérifications : ${row.name}`, submit: 'Enregistrer', body: t.div({}, t.p({ class: 'muted' }, 'Le comité vérifie uniquement l’éligibilité, le respect de la charte et l’absence de fraude. La sélection suit le classement du test.'),
    mk('eligibility', 'Éligibilité vérifiée (étudiants, établissement et résidence dans la zone, mixité)', row.eligibility_ok), mk('charter', 'Charte acceptée par les quatre membres', row.charter_ok), mk('fraud', 'Aucune fraude détectée', row.fraud_ok), note.root),
    onSubmit: async (fd) => { await app.api.admin.checks(row.id, { eligibility: fd.has('eligibility'), charter: fd.has('charter'), fraud: fd.has('fraud'), note: fd.get('note') }); } });
  if (ok) { toast('Vérifications enregistrées.', 'ok'); refresh(); }
}
async function decide(row, refresh) {
  const dec = choices({ name: 'decision', legend: 'Décision du comité', value: row.decision || '', items: [{ value: 'selected', label: 'Valider l’équipe (retenue pour la formation)' }, { value: 'not_selected', label: 'Refuser l’équipe' }] });
  const ok = await formDialog({ title: `Décision : ${row.name}`, submit: 'Enregistrer la décision', body: t.div({}, checksBadge(row),
    t.p({ class: 'muted', style: { marginTop: '.6rem' } }, 'Les équipes sont retenues dans l’ordre du classement. Il faut les trois vérifications réussies pour valider ; une équipe qui les réussit est validée tant qu’il reste une place.'), dec.root),
    onSubmit: async (fd) => { if (!fd.get('decision')) { dec.setError('Choisissez une décision.'); throw invalid(); } await app.api.admin.selection(row.id, fd.get('decision')); } });
  if (ok) { toast('Décision enregistrée.', 'ok'); refresh(); }
}
async function exception(row, members, refresh) {
  const action = select('action', 'Action', [['add', 'Ajouter une personne'], ['remove', 'Retirer une personne']], 'add');
  const email = field({ name: 'email', label: 'E-mail de la personne à ajouter', type: 'email', optional: true });
  const who = select('who', 'Personne à retirer', members.map((m) => [m.id, `${m.last_name} ${m.first_names}`]));
  const reason = field({ name: 'reason', label: 'Motif (obligatoire, tracé dans le journal)', type: 'textarea', rows: 2, required: true });
  const sync = () => { const add = action.querySelector('select').value === 'add'; email.root.hidden = !add; who.hidden = add; }; action.addEventListener('change', sync); sync();
  const ok = await formDialog({ title: `Dérogation : ${row.name}`, submit: 'Appliquer', body: t.div({}, t.p({ class: 'muted' }, 'À utiliser après le verrouillage des équipes, avec un motif.'), action, email.root, who, reason.root),
    onSubmit: async (fd) => {
      const add = fd.get('action') === 'add'; let userId = fd.get('who');
      if (add) { const u = await app.api.admin.findUser(fd.get('email') || ''); if (!u) { email.setError('Aucun compte avec cette adresse.'); throw invalid(); } userId = u.id; }
      await app.api.admin.exception(row.id, userId, fd.get('action'), fd.get('reason')); } });
  if (ok) { toast('Dérogation appliquée et tracée.', 'ok'); refresh(); }
}

export async function dashboard({ refresh }) {
  const d = await app.api.admin.dashboard();
  return t.div({}, t.h1('Tableau de bord'), t.div({ class: 'stats' }, stat('Inscrits', d.registered), stat('Équipes complètes', d.complete_teams), stat('Documents à vérifier', d.docs_to_check, true), stat('Rattrapages à traiter', d.makeups_to_handle, true, true)),
    panel('Équipes à valider', table([{ h: 'Équipe', cell: (x) => x.name }, { h: 'Membres', cell: (x) => compo(x) }, { h: 'Statut', cell: (x) => TSTATUS[x.status] },
      { h: 'Action', cell: (x) => t.button({ class: 'btn btn--sm', onclick: () => examineTeam(x.id, refresh) }, 'Examiner') }], d.teams_to_validate, { soft: true, empty: 'Aucune équipe à valider pour le moment.' })));
}

export async function registrations() {
  const st = { search: '', institution: '', status: '', page: 0 }; const size = 25;
  const inst = await app.api.admin.institutions(); const box = t.div({ 'aria-live': 'polite' });
  const search = t.input({ class: 'input', type: 'search', placeholder: 'Rechercher un nom ou un e-mail', 'aria-label': 'Rechercher un nom ou un e-mail', oninput: debounce((e) => { st.search = e.target.value; st.page = 0; load(); }) });
  const f1 = t.select({ class: 'select', 'aria-label': 'Université', onchange: (e) => { st.institution = e.target.value; st.page = 0; load(); } }, t.option({ value: '' }, 'Toutes les universités'), ...inst.map((i) => t.option({ value: i.name }, i.name)));
  const f2 = t.select({ class: 'select', 'aria-label': 'Statut', onchange: (e) => { st.status = e.target.value; st.page = 0; load(); } }, t.option({ value: '' }, 'Tous les statuts'), t.option({ value: 'registered' }, 'Inscrit'), t.option({ value: 'incomplete' }, 'Incomplet'));
  async function load() {
    const r = await app.api.admin.registrations({ ...st, size });
    box.replaceChildren(panel(null, table([{ h: 'Nom', cell: (x) => `${x.last_name || ''} ${x.first_names || ''}`.trim() || x.email }, { h: 'Université', cell: (x) => x.institution || '' }, { h: 'Commune', cell: (x) => x.locality || '' },
      { h: 'Équipe', cell: (x) => x.team_name || 'Sans équipe' }, { h: 'Charte', cell: (x) => (x.charter_accepted ? badge('Acceptée', 'badge--green') : badge('En attente', 'badge--amber')) },
      { h: 'Statut', cell: (x) => (x.completed_at && x.charter_accepted ? badge('Inscrit') : badge('Incomplet', 'badge--amber')) }], r.rows, { empty: 'Aucune inscription ne correspond.' }), pager({ page: st.page, size, total: r.total, onChange: (p) => { st.page = p; load(); } })));
  }
  await load();
  return t.div({}, t.h1('Inscriptions'), t.div({ class: 'toolbar' }, t.div({ class: 'grow' }, search), f1, f2), box);
}

export async function teams({ refresh }) {
  const rows = await app.api.admin.teams();
  return t.div({}, t.h1('Équipes'), panel(null, table([{ h: 'Équipe', cell: (x) => x.name }, { h: 'Capitaine', cell: (x) => x.captain || '' }, { h: 'Membres', cell: (x) => compo(x) }, { h: 'Statut', cell: (x) => TSTATUS[x.status] }, { h: 'Décision', cell: (x) => decisionBadge(x.decision) },
    { h: 'Action', cell: (x) => t.button({ class: 'btn btn--sm', onclick: () => examineTeam(x.id, refresh) }, 'Examiner') }], rows, { empty: 'Aucune équipe pour le moment.' })));
}

let chosen = null;
export async function results({ refresh }) {
  const acts = (await app.api.admin.activities()).filter((a) => a.status !== 'draft');
  if (!acts.length) return t.div({}, t.h1('Résultats'), panel(null, t.p({ class: 'table-empty' }, 'Aucune activité publiée pour le moment.')));
  const act = acts.find((a) => a.id === chosen) || acts[0]; const rows = await app.api.admin.results(act.id); const admin = can('admin', 'super_admin'); const published = act.status === 'results_published';
  const calc = t.button({ class: 'btn btn--ghost', disabled: published || !admin, onclick: () => run(calc, async () => { const n = await app.api.admin.computeResults(act.id); toast(`Classement calculé : ${n} équipes.`, 'ok'); refresh(); }) }, 'Calculer le classement');
  const pub = t.button({ class: 'btn btn--success', disabled: published || !admin || !rows.length, onclick: async () => { const { confirmDialog } = await import('../core/ui.js');
    if (await confirmDialog({ title: 'Publier les résultats ?', body: 'Les participants verront leur note, la note de leur équipe et son rang. Les décisions de sélection deviendront visibles. Cette action est tracée et ne peut pas être annulée.', confirm: 'Publier' })) await run(pub, async () => { await app.api.admin.publishResults(act.id); toast('Résultats publiés.', 'ok'); refresh(); }); } }, 'Publier les résultats');
  const m = (s) => `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`;
  return t.div({}, head('Résultats', t.div({ class: 'row-actions', style: { margin: 0 } }, calc, pub)),
    acts.length > 1 ? t.div({ class: 'toolbar' }, select('act', 'Activité', acts.map((a) => [a.id, a.title]), act.id, { onchange: (e) => { chosen = e.target.value; refresh(); } })) : null,
    t.div({ class: published ? 'alert alert--ok' : 'alert', style: { marginTop: '1rem' } }, published ? 'Les résultats sont publiés.' : rows.length ? 'Classement calculé, non publié. Enregistrez les vérifications, puis les décisions dans l’ordre du classement, puis publiez.' : 'Le classement n’est pas encore calculé.'),
    panel(null, table([{ h: 'Rang', cell: (x) => String(x.rank) }, { h: 'Équipe', cell: (x) => x.team }, { h: 'Note', cell: (x) => String(x.score).replace('.', ',') }, { h: 'Durée cumulée', cell: (x) => m(x.duration) }, { h: 'Décision', cell: (x) => decisionBadge(x.decision) },
      { h: 'Action', cell: (x) => (can('registration_manager', 'auditor', 'admin', 'super_admin') ? t.button({ class: 'btn btn--sm', onclick: () => examineTeam(x.team_id, refresh) }, 'Examiner') : '') }], rows, { empty: 'Aucun classement.' })),
    t.p({ class: 'hint', style: { marginTop: '1rem' } }, 'Note d’équipe = moyenne des quatre notes (un absent compte 0). En cas d’égalité : somme des durées des quatre, la durée maximale étant comptée pour un absent.'));
}
