import { app } from '../core/app.js';
import { t } from '../core/dom.js';
import { field, formDialog, toast, validate, invalid, run } from '../core/ui.js';
import { toInput, fromInput } from '../core/format.js';
import { head, panel, table, badge, select } from './kit.js';

const yn = (v) => (v ? badge('Oui', 'badge--green') : badge('Non', ''));
export async function settings({ refresh }) {
  const [ed, inst, loc] = await Promise.all([app.api.admin.edition(), app.api.admin.institutionsFull(), app.api.admin.localities()]);
  const name = field({ name: 'name', label: 'Nom de l’édition', value: ed.name, required: true });
  const opens = field({ name: 'opens', label: 'Ouverture des inscriptions (heure d’Abidjan)', type: 'datetime-local', value: toInput(ed.registration_opens_at) });
  const closes = field({ name: 'closes', label: 'Clôture des inscriptions et verrouillage des équipes', type: 'datetime-local', value: toInput(ed.registration_closes_at), hint: 'Après cette date, toute modification de composition passe par l’administration, avec un motif tracé.' });
  const size = field({ name: 'size', label: 'Nombre d’équipes retenues', type: 'number', min: 1, max: 100, value: ed.selection_size, required: true });
  const keep = field({ name: 'keep', label: 'Conservation des justificatifs (mois après l’édition)', type: 'number', min: 1, max: 36, value: ed.document_retention_months, required: true, hint: 'Six mois, à confirmer par le comité.' });
  const ends = field({ name: 'ends', label: 'Fin de l’édition', type: 'date', value: ed.ends_on || '', optional: true, hint: 'Sert au calcul de la date de suppression des justificatifs.' });
  const err = t.div({ class: 'field-error', role: 'alert', hidden: true }); const btn = t.button({ class: 'btn', type: 'submit' }, 'Enregistrer l’édition');
  const instDialog = async (r) => {
    const n = field({ name: 'name', label: 'Nom de l’établissement', value: r?.name || '', required: true, maxlength: 120 }); const sh = field({ name: 'short', label: 'Sigle', value: r?.short_name || '', optional: true, maxlength: 20, hint: 'Sert aussi au code QR de l’université.' });
    const flag = (k, label, v) => t.label({ class: 'choice choice--box', style: { marginTop: '.6rem' } }, t.input({ type: 'checkbox', name: k, checked: !!v }), t.span(label));
    const ok = await formDialog({ title: r ? 'Modifier l’établissement' : 'Ajouter un établissement', submit: 'Enregistrer', body: t.div({}, n.root, sh.root, select('pub', 'Statut', [['', 'Non précisé'], ['true', 'Public'], ['false', 'Privé']], r?.is_public == null ? '' : String(r.is_public)),
      flag('partner', 'Université partenaire (un binôme de délégués par partenaire)', r?.is_partner), flag('distance', 'Enseignement à distance (seule la résidence dans la zone compte)', r?.is_distance), flag('active', 'Proposé dans le formulaire d’inscription', r ? r.is_active : true)),
      onSubmit: async (fd) => { if (!validate([[n, (v) => (v.trim().length >= 2 ? null : 'Indiquez le nom.')]])) throw invalid();
        await app.api.admin.saveInstitution({ ...(r ? { id: r.id } : {}), name: fd.get('name').trim(), short_name: fd.get('short').trim() || null, is_public: fd.get('pub') === '' ? null : fd.get('pub') === 'true', is_partner: fd.has('partner'), is_distance: fd.has('distance'), is_active: fd.has('active') }); } });
    if (ok) { toast('Établissement enregistré.', 'ok'); refresh(); } };
  const locDialog = async () => {
    const n = field({ name: 'name', label: 'Nom de la localité', required: true, maxlength: 80 });
    const ok = await formDialog({ title: 'Ajouter une localité', submit: 'Ajouter', body: n.root, onSubmit: async () => { if (!validate([[n, (v) => (v.trim().length >= 2 ? null : 'Indiquez le nom.')]])) throw invalid(); await app.api.admin.saveLocality({ name: n.value.trim(), is_eligible: true }); } });
    if (ok) { toast('Localité ajoutée.', 'ok'); refresh(); } };
  return t.div({}, t.h1('Paramètres de l’édition'),
    panel('Édition', t.form({ novalidate: true, onsubmit: async (e) => { e.preventDefault(); err.hidden = true;
      if (!validate([[name, (v) => (v.trim() ? null : 'Indiquez un nom.')], [size, (v) => (Number(v) > 0 ? null : 'Indiquez un nombre.')], [keep, (v) => (Number(v) > 0 ? null : 'Indiquez un nombre de mois.')]])) return;
      if (opens.value && closes.value && opens.value >= closes.value) { err.textContent = 'L’ouverture doit précéder la clôture.'; err.hidden = false; return; }
      await run(btn, async () => { await app.api.admin.saveEdition(ed.id, { name: name.value.trim(), registration_opens_at: opens.value ? fromInput(opens.value) : null, registration_closes_at: closes.value ? fromInput(closes.value) : null, selection_size: Number(size.value), document_retention_months: Number(keep.value), ends_on: ends.value || null }); toast('Édition enregistrée.', 'ok'); refresh(); }, { error: (m) => { err.textContent = m; err.hidden = false; } }); } },
      name.root, t.div({ class: 'grid-2' }, opens.root, closes.root), t.div({ class: 'grid-2' }, size.root, keep.root), ends.root,
      t.p({ class: 'hint' }, `Composition d’une équipe : ${ed.team_size} membres, dont ${ed.girls_per_team} filles et ${ed.boys_per_team} garçons (paramètre de l’édition, fixé avant la création des équipes).`), err, t.div({ class: 'row-actions' }, btn))),
    panel('Établissements proposés dans le formulaire', table([{ h: 'Nom', cell: (r) => r.name }, { h: 'Sigle', cell: (r) => r.short_name || '' }, { h: 'Partenaire', cell: (r) => yn(r.is_partner) }, { h: 'À distance', cell: (r) => yn(r.is_distance) }, { h: 'Proposé', cell: (r) => yn(r.is_active) },
      { h: '', cell: (r) => t.button({ class: 'btn btn--sm btn--ghost', onclick: () => instDialog(r) }, 'Modifier') }], inst, { soft: true }), t.div({ class: 'row-actions' }, t.button({ class: 'btn btn--ghost', onclick: () => instDialog(null) }, 'Ajouter un établissement'))),
    panel('Localités éligibles', t.p({ class: 'muted' }, 'Il faut étudier dans un établissement de la zone et y résider. Pour un établissement à distance, seule la résidence dans la zone compte.'),
      table([{ h: 'Localité', cell: (r) => r.name }, { h: 'Éligible', cell: (r) => yn(r.is_eligible) },
        { h: '', cell: (r) => t.button({ class: 'btn btn--sm btn--ghost', onclick: async function () { await run(this, async () => { await app.api.admin.saveLocality({ id: r.id, is_eligible: !r.is_eligible }); refresh(); }); } }, r.is_eligible ? 'Retirer de la zone' : 'Ajouter à la zone') }], loc, { soft: true }),
      t.div({ class: 'row-actions' }, t.button({ class: 'btn btn--ghost', onclick: locDialog }, 'Ajouter une localité'))));
}
