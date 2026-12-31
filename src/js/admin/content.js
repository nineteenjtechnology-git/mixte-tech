import { app, ROLE_LABEL } from '../core/app.js';
import { t } from '../core/dom.js';
import { field, formDialog, toast, run, confirmDialog, validate, invalid } from '../core/ui.js';
import { fmtDateTime, toInput, fromInput } from '../core/format.js';
import { head, panel, table, badge, pager, debounce, can, select, CATEGORY, QSTATUS, roleLabel } from './kit.js';
import { openDialog } from '../core/ui.js';
import { qrNode, downloadQr, qrLink } from '../core/qr.js';
import { univRef } from '../api/rules.js';

const opt = (map) => Object.entries(map).map(([v, l]) => [v, Array.isArray(l) ? l[0] : l]);
const LEVELS = [[1, '1 · 1 point'], [2, '2 · 2 points'], [3, '3 · 3 points']];

// ------------------------------------------------------------------ Banque de questions
export async function questions({ refresh }) {
  const st = { status: '', level: '', category: '', q: '' }; const box = t.div();
  const approved = await app.api.admin.questions({ status: 'approved' });
  const n = (l) => approved.filter((x) => x.level === l).length;
  const load = async () => { const rows = await app.api.admin.questions(st);
    box.replaceChildren(panel(null, table([{ h: 'Énoncé', cell: (x) => (x.statement.length > 70 ? x.statement.slice(0, 70) + '…' : x.statement) }, { h: 'Catégorie', cell: (x) => CATEGORY[x.category] }, { h: 'Niveau', cell: (x) => `${x.level} · ${x.points} pt` },
      { h: 'Statut', cell: (x) => badge(...QSTATUS[x.status]) }, { h: 'Auteur', cell: (x) => x.author_label }, { h: 'Relecteur', cell: (x) => x.reviewer_label || '' },
      { h: '', cell: (x) => t.a({ class: 'btn btn--sm', href: `#/questions/${x.id}` }, x.status === 'to_review' ? 'Relire' : 'Ouvrir') }], rows, { empty: 'Aucune question ne correspond.' }))); };
  const filt = (key, label, options) => t.select({ class: 'select', 'aria-label': label, onchange: (e) => { st[key] = e.target.value; load(); } }, t.option({ value: '' }, label), ...options.map(([v, l]) => t.option({ value: v }, l)));
  await load(); const edit = can('activity_manager', 'super_admin');
  return t.div({}, head('Banque de questions', edit ? t.div({ class: 'row-actions', style: { margin: 0 } }, t.a({ class: 'btn', href: '#/questions/nouvelle' }, 'Nouvelle question'), t.button({ class: 'btn btn--ghost', onclick: () => importDialog(refresh) }, 'Importer')) : null),
    t.p({ class: 'muted', style: { marginTop: '.5rem' } }, `Questions approuvées : ${n(1)} faciles, ${n(2)} moyennes, ${n(3)} difficiles. Pour publier un test, il en faut au moins trois fois plus que le nombre tiré, pour chaque niveau.`),
    t.div({ class: 'toolbar' }, t.div({ class: 'grow' }, t.input({ class: 'input', type: 'search', placeholder: 'Rechercher dans les énoncés', 'aria-label': 'Rechercher', oninput: debounce((e) => { st.q = e.target.value; load(); }) })),
      filt('status', 'Tous les statuts', opt(QSTATUS)), filt('level', 'Tous les niveaux', LEVELS), filt('category', 'Toutes les catégories', opt(CATEGORY))), box);
}
async function importDialog(refresh) {
  const ta = field({ name: 'json', label: 'Contenu JSON', type: 'textarea', rows: 7, placeholder: '[ { "statement": "…", … } ]' });
  const file = t.input({ type: 'file', accept: 'application/json,.json', 'aria-label': 'Choisir un fichier JSON', onchange: async () => { ta.control.value = await file.files[0].text(); } });
  const n = await formDialog({ title: 'Importer des questions', submit: 'Importer', body: t.div({}, t.p({ class: 'muted' }, 'Chaque question indique son auteur et son relecteur : deux personnes différentes, sinon tout le fichier est refusé. Les questions importées sont approuvées et leurs clés rangées dans la table des clés.'),
    t.details({ style: { margin: '.8rem 0' } }, t.summary('Voir le format attendu'), t.pre({ style: { overflow: 'auto', fontSize: '.85rem', background: 'var(--violet-tint)', padding: '.8rem', borderRadius: '12px' } },
      '[\n  {\n    "statement": "Quelle est la capitale politique de la Côte d’Ivoire ?",\n    "category": "general",   // logic, digital ou general\n    "level": 1,                // 1, 2 ou 3\n    "choices": ["Abidjan", "Yamoussoukro", "Bouaké"],\n    "correct": 1,              // position de la bonne réponse, à partir de 0\n    "author": "Nom de l’auteur",\n    "reviewer": "Nom du relecteur"\n  }\n]')), file, ta.root),
    onSubmit: async () => { let items; try { items = JSON.parse(ta.value.replace(/\/\/.*$/gm, '')); } catch { throw new Error('mt:json_invalid'); } return app.api.admin.importQuestions(items); } });
  if (typeof n === 'number') { toast(`${n} question${n > 1 ? 's importées' : ' importée'}.`, 'ok'); refresh(); }
}
export async function question({ params, go }) {
  const isNew = params.id === 'nouvelle';
  const q = isNew ? { statement: '', category: 'logic', level: 1, choices: ['', '', '', ''], correct: 0, status: 'draft', author: null, reviewer: null } : await app.api.admin.question(params.id);
  const edit = can('activity_manager', 'super_admin') && q.status !== 'archived';
  const statement = field({ name: 'statement', label: 'Énoncé', type: 'textarea', rows: 3, value: q.statement, required: true, maxlength: 1000 });
  const cat = select('category', 'Catégorie', opt(CATEGORY), q.category); const lvl = select('level', 'Niveau', LEVELS, q.level);
  const answers = q.choices.map((c, i) => t.div({ style: { display: 'flex', alignItems: 'center', gap: '.7rem', marginTop: '.6rem' } },
    t.input({ type: 'radio', name: 'correct', value: i, checked: q.correct === i, 'aria-label': `Bonne réponse : ${i + 1}`, style: { width: '1.4rem', height: '1.4rem', accentColor: 'var(--violet)', flex: 'none' } }),
    t.input({ class: 'input', name: 'a' + i, value: c, placeholder: `Réponse ${String.fromCharCode(65 + i)}`, 'aria-label': `Réponse ${String.fromCharCode(65 + i)}`, maxlength: 300 })));
  const err = t.div({ class: 'field-error', role: 'alert', hidden: true });
  const form = t.form({ novalidate: true });
  const save = (submit) => async function () {
    err.hidden = true; const fd = new FormData(form); const choices = [0, 1, 2, 3].map((i) => fd.get('a' + i).trim());
    if (!validate([[statement, (v) => (v.trim().length >= 5 ? null : 'Rédigez l’énoncé (5 caractères au moins).')]])) return;
    if (choices.some((c) => !c)) { err.textContent = 'Renseignez les quatre réponses.'; err.hidden = false; return; }
    await run(this, async () => { await app.api.admin.saveQuestion({ id: isNew ? null : params.id, statement: statement.value, category: fd.get('category'), level: Number(fd.get('level')), choices, correct: Number(fd.get('correct') ?? 0), submit }); toast(submit ? 'Question envoyée à la relecture.' : 'Brouillon enregistré.', 'ok'); go('/questions'); }, { error: (m) => { err.textContent = m; err.hidden = false; } });
  };
  form.append(statement.root, t.div({ class: 'grid-2' }, cat, lvl), t.p({ class: 'label', style: { fontWeight: 700, marginTop: '1.1rem' } }, 'Réponses (cocher la bonne)'), ...answers, err,
    edit ? t.div({ class: 'row-actions' }, t.button({ class: 'btn btn--ghost', type: 'button', onclick: save(false) }, 'Enregistrer le brouillon'), t.button({ class: 'btn', type: 'button', onclick: save(true) }, 'Envoyer à la relecture')) : null);
  if (!edit) form.querySelectorAll('input,textarea,select').forEach((e) => { e.disabled = true; });
  const review = q.status === 'to_review' && can('activity_manager', 'super_admin');
  const approve = t.button({ class: 'btn btn--success btn--block', type: 'button', onclick: () => run(approve, async () => { await app.api.admin.reviewQuestion(params.id, true); toast('Question approuvée.', 'ok'); go('/questions'); }) }, 'Approuver');
  const back = t.button({ class: 'btn btn--ghost btn--block', type: 'button', onclick: async () => { const note = field({ name: 'note', label: 'Message pour l’auteur', type: 'textarea', rows: 3, optional: true });
    const ok = await formDialog({ title: 'Renvoyer à l’auteur', submit: 'Renvoyer', body: note.root, onSubmit: async (fd) => { await app.api.admin.reviewQuestion(params.id, false, fd.get('note')); } }); if (ok) { toast('Question renvoyée à l’auteur.', 'ok'); go('/questions'); } } }, 'Renvoyer à l’auteur');
  return t.div({}, t.p({ class: 'eyebrow' }, t.a({ href: '#/questions' }, 'Banque de questions')),
    t.div({ class: 'split', style: { marginTop: '.75rem' } }, panel(q.status === 'to_review' ? 'Question à relire' : isNew ? 'Nouvelle question' : 'Question', form),
      t.aside({ class: 'panel stack', style: { '--gap': '.7rem', marginTop: '1.25rem' } }, t.div({}, badge(...QSTATUS[q.status])), t.p('Auteur : ', q.author || 'vous'), t.p('Relecteur : ', q.reviewer || 'à désigner'),
        t.p({ class: 'hint' }, 'Le relecteur doit être une autre personne que l’auteur.'), q.review_note ? t.div({ class: 'alert alert--warn' }, `Retour du relecteur : ${q.review_note}`) : null,
        q.status === 'approved' && edit ? t.p({ class: 'hint' }, 'Modifier une question approuvée la renvoie en relecture.') : null, review ? [approve, back] : null)));
}

// ------------------------------------------------------------------ Activités
let currentAct = null;
export async function activities({ refresh }) {
  const list = await app.api.admin.activities(); const editable = can('activity_manager', 'admin', 'super_admin');
  const a = currentAct === 'new' ? null : list.find((x) => x.id === currentAct) || list[0] || null; const locked = !!a?.locked || a?.status === 'results_published' || !editable;
  const v = (x) => (x ? toInput(x) : '');
  const title = field({ name: 'title', label: 'Titre', value: a?.title || 'Test d’entrée', required: true, maxlength: 120 });
  const opens = field({ name: 'opens', label: 'Ouverture', type: 'datetime-local', value: v(a?.opens_at), required: true }); const closes = field({ name: 'closes', label: 'Fermeture', type: 'datetime-local', value: v(a?.closes_at), required: true });
  const dur = [[15, '15 min'], [30, '30 min'], [45, '45 min'], [60, '1 h'], [90, '1 h 30'], [120, '2 h']]; const d0 = a?.max_duration_minutes || 60; if (!dur.some(([x]) => x === d0)) dur.push([d0, `${d0} min`]);
  const duration = select('duration', 'Durée maximale d’une tentative', dur, d0); const attempts = select('attempts', 'Nombre de tentatives', [[1, '1'], [2, '2'], [3, '3']], a?.max_attempts || 1);
  const cnt = (name, label, val) => select(name, label, Array.from({ length: 31 }, (_, i) => [i, String(i)]), val ?? 0);
  const easy = cnt('easy', 'Faciles', a?.easy_count ?? 3); const medium = cnt('medium', 'Moyennes', a?.medium_count ?? 2); const hard = cnt('hard', 'Difficiles', a?.hard_count ?? 1);
  const ms = field({ name: 'ms', label: 'Session principale : début', type: 'datetime-local', value: v(a?.main?.starts_at), required: true }); const me = field({ name: 'me', label: 'Session principale : fin', type: 'datetime-local', value: v(a?.main?.ends_at), required: true });
  const ks = field({ name: 'ks', label: 'Rattrapage : début', type: 'datetime-local', value: v(a?.makeup?.starts_at), optional: true }); const ke = field({ name: 'ke', label: 'Rattrapage : fin', type: 'datetime-local', value: v(a?.makeup?.ends_at), optional: true });
  const err = t.div({ class: 'field-error', role: 'alert', hidden: true });
  const form = t.form({ novalidate: true }, title.root, t.div({ class: 'grid-2' }, opens.root, closes.root), t.div({ class: 'grid-2' }, duration, attempts),
    t.p({ style: { fontWeight: 700, marginTop: '1.2rem' } }, 'Composition du tirage'), t.div({ style: { display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: '0 1rem' } }, easy, medium, hard),
    t.p({ style: { fontWeight: 700, marginTop: '1.2rem' } }, 'Créneaux (heure d’Abidjan)'), t.div({ class: 'grid-2' }, ms.root, me.root), t.div({ class: 'grid-2' }, ks.root, ke.root), err);
  if (locked) form.querySelectorAll('input,select,textarea').forEach((e) => { e.disabled = true; });
  const body = () => { const g = (n) => form.elements[n].value; return { id: a?.id || null, title: title.value, opens_at: fromInput(opens.value), closes_at: fromInput(closes.value), max_duration_minutes: Number(g('duration')), max_attempts: Number(g('attempts')),
    easy_count: Number(g('easy')), medium_count: Number(g('medium')), hard_count: Number(g('hard')), main_start: fromInput(ms.value), main_end: fromInput(me.value), makeup_start: fromInput(ks.value), makeup_end: fromInput(ke.value) }; };
  const ok = () => { err.hidden = true; const b = body(); const m = (s) => { err.textContent = s; err.hidden = false; return false; };
    if (b.title.trim().length < 3) return m('Indiquez un titre.'); if (!b.opens_at || !b.closes_at || b.opens_at >= b.closes_at) return m('L’ouverture doit précéder la fermeture.');
    if (!b.main_start || b.main_start >= b.main_end) return m('Définissez la session principale (début avant fin).'); if (b.makeup_start && b.makeup_start >= b.makeup_end) return m('Le rattrapage doit commencer avant de finir.');
    if (b.easy_count + b.medium_count + b.hard_count === 0) return m('Choisissez au moins une question à tirer.'); return true; };
  const saveBtn = t.button({ class: 'btn btn--ghost', type: 'button', disabled: locked, onclick: () => ok() && run(saveBtn, async () => { currentAct = await app.api.admin.saveActivity(body()); toast('Réglages enregistrés.', 'ok'); refresh(); }, { error: (m) => { err.textContent = m; err.hidden = false; } }) }, 'Enregistrer');
  const pub = t.button({ class: 'btn btn--success btn--block', type: 'button', disabled: locked || a?.status !== 'draft' && !!a, onclick: async () => { if (!ok()) return;
    if (!(await confirmDialog({ title: 'Publier l’activité ?', body: 'Elle devient visible des participants. Après l’ouverture, les réglages sont verrouillés. La banque doit contenir au moins trois fois le nombre de questions tirées, pour chaque niveau.', confirm: 'Publier' }))) return;
    await run(pub, async () => { currentAct = await app.api.admin.saveActivity(body()); await app.api.admin.publishActivity(currentAct); toast('Activité publiée.', 'ok'); refresh(); }, { error: (m) => toast(m, 'error') }); } }, 'Publier');
  const status = !a ? ['Brouillon', 'badge--amber'] : { draft: ['Brouillon', 'badge--amber'], published: ['Publiée', 'badge--green'], results_published: ['Résultats publiés', 'badge--green'] }[a.status];
  return t.div({}, head('Réglages de l’activité', editable ? t.button({ class: 'btn btn--ghost', onclick: () => { currentAct = 'new'; refresh(); } }, 'Nouvelle activité') : null),
    list.length > 1 ? t.div({ class: 'toolbar' }, select('act', 'Activité', list.map((x) => [x.id, x.title]), a?.id, { onchange: (e) => { currentAct = e.target.value; refresh(); } })) : null,
    t.div({ class: 'split', style: { marginTop: '1.25rem' } }, panel(null, form, t.div({ class: 'row-actions' }, saveBtn)), t.aside({ class: 'stack', style: { '--gap': '1rem', marginTop: '1.25rem' } },
      t.div({ class: 'panel', style: { marginTop: 0 } }, badge(...status), t.p({ class: 'muted', style: { marginTop: '.6rem' } }, 'Les réglages sont verrouillés après l’ouverture de l’activité.')), editable ? pub : null)));
}

// ------------------------------------------------------------------ Annonces, journal, caravane, accès
const AUD = { public: 'Public (site)', participants: 'Participants', delegates: 'Délégués' };
export async function announcements({ refresh }) {
  const rows = await app.api.admin.announcements(); const edit = can('content_manager', 'admin', 'super_admin');
  const dialog = async (a) => {
    const title = field({ name: 'title', label: 'Titre', value: a?.title || '', required: true, maxlength: 120 }); const body = field({ name: 'body', label: 'Texte', type: 'textarea', rows: 5, value: a?.body || '', required: true, maxlength: 4000 });
    const ok = await formDialog({ title: a ? 'Modifier l’annonce' : 'Nouvelle annonce', submit: 'Enregistrer', body: t.div({}, title.root, body.root, select('audience', 'Destinataires', opt(AUD), a?.audience || 'participants'),
      t.label({ class: 'choice choice--box', style: { marginTop: '1rem' } }, t.input({ type: 'checkbox', name: 'publish', checked: !!a?.published_at }), t.span('Publiée'))),
      onSubmit: async (fd) => { if (!validate([[title, (x) => (x.trim().length >= 3 ? null : 'Indiquez un titre.')], [body, (x) => (x.trim().length >= 3 ? null : 'Rédigez le texte.')]])) throw invalid();
        await app.api.admin.saveAnnouncement({ id: a?.id, title: fd.get('title'), body: fd.get('body'), audience: fd.get('audience'), publish: fd.has('publish'), published_at: a?.published_at }); } });
    if (ok) { toast('Annonce enregistrée.', 'ok'); refresh(); } };
  return t.div({}, head('Annonces', edit ? t.button({ class: 'btn', onclick: () => dialog(null) }, 'Nouvelle annonce') : null), panel(null, table([{ h: 'Titre', cell: (a) => a.title }, { h: 'Destinataires', cell: (a) => AUD[a.audience] },
    { h: 'Statut', cell: (a) => (a.published_at ? badge('Publiée', 'badge--green') : badge('Brouillon', 'badge--amber')) }, { h: 'Action', cell: (a) => (edit ? t.div({ class: 'actions' }, t.button({ class: 'btn btn--sm btn--ghost', onclick: () => dialog(a) }, 'Modifier'),
      t.button({ class: 'btn btn--sm btn--danger', onclick: async () => { if (await confirmDialog({ title: 'Supprimer l’annonce ?', body: a.title, confirm: 'Supprimer', danger: true })) { await app.api.admin.deleteAnnouncement(a.id); refresh(); } } }, 'Supprimer')) : '') }], rows, { empty: 'Aucune annonce.' })));
}
export async function audit() {
  const st = { search: '', page: 0 }; const size = 30; const box = t.div();
  const load = async () => { const r = await app.api.admin.audit({ ...st, size });
    box.replaceChildren(panel(null, table([{ h: 'Date', cell: (x) => fmtDateTime(x.at) }, { h: 'Qui', cell: (x) => x.actor_label || 'Système' }, { h: 'Rôle', cell: (x) => (x.actor_role ? roleLabel(x.actor_role) : '') }, { h: 'Action', cell: (x) => t.code(x.action) }, { h: 'Cible', cell: (x) => x.entity || '' }], r.rows, { empty: 'Aucune entrée.', soft: true }),
      pager({ page: st.page, size, total: r.total, onChange: (p) => { st.page = p; load(); } }))); };
  await load();
  return t.div({}, t.h1('Journal d’audit'), t.p({ class: 'muted', style: { marginTop: '.5rem' } }, 'Écrit uniquement par la base, en ajout seul : aucune modification ni suppression n’est possible, même pour un super administrateur.'),
    t.div({ class: 'toolbar' }, t.div({ class: 'grow' }, t.input({ class: 'input', type: 'search', placeholder: 'Filtrer par action, par exemple document', 'aria-label': 'Filtrer par action', oninput: debounce((e) => { st.search = e.target.value; st.page = 0; load(); }) }))), box);
}
export async function caravan() {
  const inst = await app.api.admin.institutionsFull(); const qty = field({ name: 'qty', label: 'Quantité de prospectus', type: 'number', min: 1, inputmode: 'numeric', required: true });
  const which = select('inst', 'Université', inst.map((i) => [i.id, i.name])); const btn = t.button({ class: 'btn', type: 'submit' }, 'Attribuer');
  const showQr = (i) => { const link = qrLink(univRef(i)); const dlg = openDialog(t.div({ class: 'stack', style: { '--gap': '1rem', textAlign: 'center' } }, t.h2({ id: 'dlg-title' }, `Code QR : ${i.name}`), t.div({ style: { display: 'grid', placeItems: 'center' } }, qrNode(link, 220)),
    t.p({ class: 'muted', style: { overflowWrap: 'anywhere' } }, link), t.div({ class: 'dialog__foot', style: { justifyContent: 'center' } }, t.button({ class: 'btn btn--sm', onclick: () => downloadQr(link, `mixte-tech-qr-${univRef(i)}.svg`) }, 'Télécharger (SVG)'), t.button({ class: 'btn btn--sm btn--ghost', onclick: () => dlg.close() }, 'Fermer')))); };
  return t.div({}, t.h1('Caravane'),
    panel('Codes QR par université', t.p({ class: 'muted' }, 'Un code par université figure sur les prospectus ; chaque délégué dispose en plus de son propre code dans son espace. Le code d’origine est gardé avec le profil, sans donnée supplémentaire.'),
      table([{ h: 'Université', cell: (i) => i.name }, { h: 'Partenaire', cell: (i) => (i.is_partner ? 'Oui' : 'Non') }, { h: 'Code', cell: (i) => t.code(univRef(i)) }, { h: '', cell: (i) => t.button({ class: 'btn btn--sm', onclick: () => showQr(i) }, 'Code QR') }], inst, { soft: true })),
    panel('Attribuer des prospectus à une université', t.p({ class: 'muted' }, 'Le délégué déclare ensuite ce qu’il distribue. Il ne voit que les totaux de son université.'),
    t.form({ novalidate: true, onsubmit: async (e) => { e.preventDefault(); if (!validate([[qty, (v) => (Number(v) > 0 ? null : 'Indiquez une quantité.')]])) return;
      await run(btn, async () => { await app.api.admin.allocateFlyers(which.querySelector('select').value, Number(qty.value)); toast('Prospectus attribués.', 'ok'); qty.control.value = ''; }); } }, which, qty.root, t.div({ class: 'row-actions' }, btn))));
}
export async function access({ refresh }) {
  const [staff, inst] = await Promise.all([app.api.admin.staff(), app.api.admin.institutions()]);
  const email = field({ name: 'email', label: 'E-mail du compte', type: 'email', required: true, hint: 'La personne doit d’abord avoir créé son compte.' });
  const role = select('role', 'Rôle', Object.entries(ROLE_LABEL), 'participant'); const uni = select('inst', 'Université (délégués)', inst.map((i) => [i.id, i.name]));
  const btn = t.button({ class: 'btn', type: 'submit' }, 'Appliquer le rôle');
  return t.div({}, t.h1('Accès et rôles'), t.p({ class: 'muted', style: { marginTop: '.5rem' } }, 'Réservé aux super administrateurs. Chaque changement est tracé. Comptes nominatifs uniquement : aucun compte partagé.'),
    panel('Personnel et délégués', table([{ h: 'E-mail', cell: (s) => s.email || '' }, { h: 'Rôle', cell: (s) => roleLabel(s.role) }, { h: 'Université', cell: (s) => inst.find((i) => i.id === s.institution_id)?.name || '' }], staff, { soft: true })),
    panel('Attribuer un rôle', t.form({ novalidate: true, onsubmit: async (e) => { e.preventDefault(); if (!validate([[email, (v) => (/^\S+@\S+\.\S+$/.test(v) ? null : 'Saisissez une adresse e-mail.')]])) return;
      await run(btn, async () => { const u = await app.api.admin.findUser(email.value); if (!u) return email.setError('Aucun compte avec cette adresse.'); await app.api.admin.setRole(u.id, role.querySelector('select').value, uni.querySelector('select').value); toast('Rôle appliqué.', 'ok'); refresh(); }, { error: (m) => email.setError(m) }); } },
      email.root, role, uni, t.div({ class: 'row-actions' }, btn))));
}
