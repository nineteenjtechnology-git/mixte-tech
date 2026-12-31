import { app } from '../core/app.js';
import { t, copyText } from '../core/dom.js';
import { field, run, toast, confirmDialog, validate } from '../core/ui.js';
import { joinMessage } from '../core/errors.js';
import { plural } from '../core/format.js';

const GENDER = { F: 'Fille', M: 'Garçon' };
const STATUS = { draft: ['Brouillon', 'badge--green'], complete: ['Complète', 'badge--green'], submitted: ['Soumise', 'badge--yellow'] };

async function notices() {
  const list = await app.api.notifications.list().catch(() => []);
  const unread = list.filter((n) => !n.read_at);
  return [...unread.map((n) => { const box = t.div({ class: 'alert alert--warn row-card', style: { marginTop: '1rem', borderRadius: 'var(--r-md)' }, role: 'status' }, t.span(n.body),
    t.button({ class: 'link-btn', onclick: async () => { await app.api.notifications.markRead(n.id); box.remove(); } }, 'Fermer')); return box; }),
  null];
}
const announcement = async () => { const n = (await app.api.announcements.list().catch(() => []))[0]; return n ? t.div({ class: 'alert', style: { marginTop: '1.25rem' } }, t.b(`Annonce : ${n.title}. `), n.body) : null; };
function slotsText(free) {
  const f = free.F; const m = free.M;
  if (!f && !m) return 'Votre équipe est complète : 2 filles et 2 garçons.';
  const parts = [f ? `${plural(f, 'place')} pour ${f > 1 ? 'des filles' : 'une fille'}` : '', m ? `${plural(m, 'place')} pour ${m > 1 ? 'des garçons' : 'un garçon'}` : ''].filter(Boolean);
  return `Il reste ${parts.join(' et ')}.`;
}
const memberRow = (m) => t.div({ class: 'row-card' }, t.div({}, m.name, (m.is_captain || m.is_me) ? t.small([m.is_captain ? 'Capitaine' : '', m.is_me ? (m.is_captain ? ' · vous' : 'Vous') : ''].join('')) : null), t.b(GENDER[m.gender]));

export async function view({ go }) {
  const team = await app.api.team.mine(); const notes = await notices(); const news = await announcement();
  if (!team) return t.div({}, t.p({ class: 'eyebrow' }, 'Équipe'), t.h1('Votre équipe'), ...notes,
    t.p({ class: 'muted', style: { margin: '1rem 0 1.5rem', fontSize: '1.1875rem' } }, 'Une équipe compte 4 membres : 2 filles et 2 garçons. Créez la vôtre ou rejoignez celle d’un camarade avec son code.'),
    t.div({ class: 'actions-bar' }, t.a({ class: 'btn btn--block', href: '#/equipe/creer' }, 'Créer mon équipe'), t.a({ class: 'btn btn--ghost btn--block', href: '#/equipe/rejoindre' }, 'Rejoindre avec un code')));
  const [label, cls] = STATUS[team.status];
  const free = [...Array(team.free.F)].map(() => 'fille').concat([...Array(team.free.M)].map(() => 'garçon'));
  const copy = t.button({ class: 'btn btn--block', type: 'button', onclick: async () => { await copyText(team.code); copy.textContent = 'Code copié'; toast('Code copié.', 'ok'); setTimeout(() => { copy.textContent = 'Copier le code'; }, 2200); } }, 'Copier le code');
  return t.div({}, t.p({ class: 'eyebrow' }, 'Mon équipe'), t.h1(team.name), ...notes,
    t.div({ class: 'badges', style: { marginTop: '1rem' } }, t.span({ class: `badge ${cls}` }, label), t.span({ class: 'badge' }, `${team.members.length} membres sur ${team.team_size || 4}`)),
    t.div({ class: 'callout', style: { marginTop: '1.1rem' }, role: 'status' }, slotsText(team.free)),
    t.div({ class: 'stack', style: { '--gap': '.8rem', marginTop: '1.1rem' } }, ...team.members.map(memberRow), ...free.map((g) => t.div({ class: 'slot-free' }, `Place libre · ${g}`))),
    team.is_captain ? t.div({ class: 'row-card row-card--paper', style: { display: 'block', marginTop: '1.1rem' } }, t.p({ class: 'muted' }, 'Code d’équipe (visible du capitaine)'), t.p({ class: 'code', 'aria-label': `Code d’équipe ${team.code.split('').join(' ')}` }, team.code)) : t.p({ class: 'hint', style: { marginTop: '1rem' } }, 'Le code d’équipe est visible du capitaine seulement.'),
    news, t.div({ class: 'actions-bar' }, team.is_captain ? [copy, t.a({ class: 'btn btn--ghost btn--block', href: '#/equipe/gerer' }, 'Gérer l’équipe')] :
      t.button({ class: 'btn btn--ghost btn--block', type: 'button', disabled: team.locked, onclick: async function () { if (await confirmDialog({ title: 'Quitter l’équipe ?', body: 'Votre place sera libérée pour un autre membre du même genre.', confirm: 'Quitter', danger: true })) await run(this, async () => { await app.api.team.leave(); go('/equipe'); }); } }, 'Quitter l’équipe')));
}

export async function join({ go }) {
  const code = field({ name: 'code', label: 'Code d’équipe', placeholder: 'XXXX-XXXX', autocomplete: 'off', maxlength: 9, required: true });
  code.control.classList.add('input--code'); code.control.setAttribute('autocapitalize', 'characters'); code.control.setAttribute('spellcheck', 'false');
  code.control.addEventListener('input', () => { const raw = code.control.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8); code.control.value = raw.length > 4 ? `${raw.slice(0, 4)}-${raw.slice(4)}` : raw; if (code.control.getAttribute('aria-invalid') === 'true') code.setError(''); });
  const btn = t.button({ class: 'btn btn--block', type: 'submit' }, 'Rejoindre');
  const form = t.form({ novalidate: true, onsubmit: async (e) => {
    e.preventDefault();
    if (!validate([[code, (v) => (v.replace(/[^A-Za-z0-9]/g, '').length === 8 ? null : 'Le code compte 8 caractères, par exemple K7M2-9QXA.')]])) return;
    await run(btn, async () => {
      const r = await app.api.team.join(code.value);
      if (!r.ok) { code.setError(joinMessage(r)); code.control.classList.remove('shake'); void code.control.offsetWidth; code.control.classList.add('shake'); code.control.focus(); return; }
      toast('Vous avez rejoint l’équipe.', 'ok'); go('/equipe');
    });
  } }, code.root, t.div({ style: { marginTop: '1.1rem' } }, btn));
  return t.div({}, t.p({ class: 'eyebrow' }, 'Équipe'), t.h1('Rejoindre une équipe'),
    t.p({ class: 'muted', style: { margin: '.75rem 0 .5rem', fontSize: '1.1875rem' } }, 'Une équipe compte 4 membres : 2 filles et 2 garçons. Demandez le code à votre capitaine.'), form,
    t.p({ class: 'center', style: { marginTop: '1.25rem' } }, 'Pas encore d’équipe ? ', t.a({ href: '#/equipe/creer' }, 'Créer la mienne')));
}

export async function create({ go }) {
  const name = field({ name: 'name', label: 'Nom de l’équipe', maxlength: 40, autocomplete: 'off', required: true, hint: 'De 3 à 40 caractères. Vous serez le capitaine ou la capitaine : vous recevrez le code à partager.' });
  const btn = t.button({ class: 'btn btn--block', type: 'submit' }, 'Créer mon équipe');
  return t.div({}, t.p({ class: 'eyebrow' }, 'Équipe'), t.h1('Créer mon équipe'), t.form({ novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); if (!validate([[name, (v) => (v.trim().length >= 3 ? null : 'Le nom compte au moins 3 caractères.')]])) return;
    await run(btn, async () => { await app.api.team.create(name.value); toast('Équipe créée. Partagez le code avec vos coéquipiers.', 'ok'); go('/equipe'); }, { error: (m) => name.setError(m) });
  } }, name.root, t.div({ style: { marginTop: '1.1rem' } }, btn)),
    t.p({ class: 'center', style: { marginTop: '1.25rem' } }, 'Vous avez déjà un code ? ', t.a({ href: '#/equipe/rejoindre' }, 'Rejoindre une équipe')));
}

export async function manage({ go }) {
  const team = await app.api.team.mine(); if (!team?.is_captain) { go('/equipe'); return t.div(); }
  const redraw = () => go('/equipe/gerer');
  const rows = team.members.filter((m) => !m.is_me).map((m) => t.div({ class: 'row-card row-card--paper' }, t.span(m.name, ' ', t.small({ style: { display: 'inline', marginLeft: '.3rem' } }, GENDER[m.gender])),
    t.button({ class: 'btn btn--sm btn--ghost', type: 'button', disabled: team.locked, onclick: async function () {
      if (await confirmDialog({ title: `Retirer ${m.name} ?`, body: `La place sera libérée pour ${m.gender === 'F' ? 'une fille' : 'un garçon'} et la personne sera prévenue.`, confirm: 'Retirer', danger: true }))
        await run(this, async () => { await app.api.team.remove(m.user_id); toast('Membre retiré.', 'ok'); redraw(); }); } }, 'Retirer')));
  const copy = t.button({ class: 'btn btn--sm', type: 'button', onclick: async () => { await copyText(team.code); toast('Code copié.', 'ok'); } }, 'Copier');
  const renew = t.button({ class: 'link-btn', type: 'button', disabled: team.locked, onclick: async function () { if (await confirmDialog({ title: 'Générer un nouveau code ?', body: 'L’ancien code ne fonctionnera plus. Les membres déjà dans l’équipe ne sont pas touchés.', confirm: 'Générer' })) await run(this, async () => { await app.api.team.regenerateCode(); toast('Nouveau code généré.', 'ok'); redraw(); }); } }, 'Générer un nouveau code');
  const toggle = t.button({ class: 'link-btn', type: 'button', disabled: team.locked, onclick: function () { run(this, async () => { await app.api.team.setCodeActive(!team.code_active); toast(team.code_active ? 'Code désactivé : plus personne ne peut rejoindre.' : 'Code réactivé.', 'ok'); redraw(); }); } }, team.code_active ? 'Désactiver le code' : 'Réactiver le code');
  const dissolve = t.button({ class: 'btn btn--ghost btn--block', type: 'button', disabled: team.locked, onclick: async function () {
    if (await confirmDialog({ title: 'Dissoudre l’équipe ?', body: 'L’équipe sera supprimée et ses membres pourront en rejoindre une autre. Cette action est définitive.', confirm: 'Dissoudre', danger: true })) await run(this, async () => { await app.api.team.dissolve(); toast('Équipe dissoute.', 'ok'); go('/equipe'); }); } }, 'Dissoudre l’équipe');
  return t.div({ style: { display: 'flex', flexDirection: 'column', flex: 1 } }, t.p({ class: 'eyebrow' }, 'Mon équipe'), t.h1('Gérer l’équipe'),
    t.div({ class: 'card', style: { marginTop: '1.1rem' } }, t.p({ class: 'muted' }, 'Code d’équipe'), t.p({ class: 'code', style: { margin: '.4rem 0 .8rem' } }, team.code), t.div({ class: 'row-actions', style: { margin: 0, alignItems: 'center' } }, copy, renew, toggle), team.code_active ? null : t.p({ class: 'hint' }, 'Code désactivé : personne ne peut rejoindre l’équipe avec lui.')),
    t.h2({ style: { fontSize: '1.4rem', margin: '1.4rem 0 .7rem' } }, 'Membres'),
    rows.length ? t.div({ class: 'stack', style: { '--gap': '.8rem' } }, ...rows) : t.p({ class: 'muted' }, 'Vous êtes seul(e) dans l’équipe pour le moment.'),
    t.div({ class: 'callout', style: { marginTop: '1.1rem' } }, team.locked ? 'Les inscriptions sont closes : pour toute modification, il faut passer par l’organisation.' : 'Avant la clôture des inscriptions, vous pouvez retirer un membre ou dissoudre l’équipe. Après, il faut passer par l’organisation.'),
    t.div({ style: { flex: 1 } }), t.div({ class: 'actions-bar' }, dissolve));
}
