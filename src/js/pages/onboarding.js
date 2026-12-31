import { app } from '../core/app.js';
import { t } from '../core/dom.js';
import { field, choices, run, validate, toast } from '../core/ui.js';
import { isPhone } from '../api/rules.js';

const stepHead = (n, label) => [t.p({ class: 'step' }, `Étape ${n} sur 3 · ${label}`),
  t.div({ class: 'progress', style: { '--p': `${Math.round((n / 3) * 100)}%` }, role: 'progressbar', 'aria-valuenow': n, 'aria-valuemin': 1, 'aria-valuemax': 3, 'aria-label': `Étape ${n} sur 3` }, t.i())];
const opts = (list, key, val, placeholder) => [['', placeholder], ...list.map((x) => [x[key], x[val]])];

export async function profile({ go }) {
  const [lk, p] = await Promise.all([app.api.lookups(), app.api.profile.get()]);
  const locked = p.completed;                       // genre et mention « moins de 18 ans » figés après complétion
  const last = field({ name: 'last_name', label: 'Nom', value: p.last_name || '', autocomplete: 'family-name', maxlength: 80, required: true });
  const first = field({ name: 'first_names', label: 'Prénoms', value: p.first_names || '', autocomplete: 'given-name', maxlength: 80, required: true });
  const phone = field({ name: 'phone', label: 'Téléphone', type: 'tel', value: p.phone || '', autocomplete: 'tel', inputmode: 'tel', placeholder: '+225 07 00 00 00 00', required: true });
  const gender = choices({ name: 'gender', legend: 'Genre', optionalLabel: '(visible de votre équipe et de l’organisation)', cols2: true, value: p.gender || '', items: [{ value: 'F', label: 'Fille' }, { value: 'M', label: 'Garçon' }] });
  if (locked) gender.root.querySelectorAll('input').forEach((i) => { i.disabled = true; });
  const inst = field({ name: 'institution_id', label: 'Établissement', value: p.institution_id || '', required: true, options: opts(lk.institutions, 'id', 'name', 'Choisir votre établissement') });
  const filiere = field({ name: 'field_of_study', label: 'Filière', value: p.field_of_study || '', maxlength: 80, required: true });
  const level = field({ name: 'level', label: 'Niveau', value: p.level || '', required: true, options: opts(lk.levels, 'code', 'label', 'Choisir') });
  const commune = field({ name: 'locality_id', label: 'Commune de résidence', value: p.locality_id || '', required: true, options: opts(lk.localities, 'id', 'name', 'Choisir votre commune') });
  const minor = t.label({ class: 'choice choice--box', style: { marginTop: '1.4rem' } }, t.input({ type: 'checkbox', name: 'is_minor', checked: !!p.is_minor, disabled: locked }), t.span('J’ai moins de 18 ans'));
  const srcSaved = p.source || sessionStorage.getItem('mt-src') || '';
  const source = field({ name: 'source', label: 'Comment avez-vous connu Mixte-Tech ?', optional: true, value: srcSaved, options: opts(lk.sources, 'code', 'label', 'Choisir') });
  const err = t.div({ class: 'field-error', role: 'alert', hidden: true }); const btn = t.button({ class: 'btn btn--block', type: 'submit' }, 'Continuer');
  const need = (m) => (v) => (String(v).trim() ? null : m);
  const form = t.form({ novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true;
    if (!validate([[last, need('Indiquez votre nom.')], [first, need('Indiquez vos prénoms.')], [phone, (v) => (isPhone(v) ? null : 'Saisissez un numéro valable (8 à 15 chiffres).')],
      [inst, need('Choisissez votre établissement.')], [filiere, need('Indiquez votre filière.')], [level, need('Choisissez votre niveau.')], [commune, need('Choisissez votre commune.')]])) return;
    if (!locked && !gender.value) { gender.setError('Indiquez votre genre.'); gender.root.querySelector('input').focus(); return; }
    await run(btn, async () => {
      await app.api.profile.save({ last_name: last.value, first_names: first.value, phone: phone.value, gender: locked ? p.gender : gender.value, institution_id: inst.value, field_of_study: filiere.value, level: level.value,
        locality_id: commune.value, is_minor: locked ? p.is_minor : minor.querySelector('input').checked, source: source.value || null, ...(p.referral ? {} : { referral: sessionStorage.getItem('mt-ref') || null }) });
      go(p.charter_accepted ? '/equipe' : '/engagements');
    }, { error: (m) => { err.textContent = m; err.hidden = false; } });
  } },
    t.div({ class: 'grid-2' }, last.root, first.root), phone.root, gender.root, inst.root, t.div({ class: 'grid-2' }, filiere.root, level.root), commune.root, minor,
    locked ? t.p({ class: 'hint' }, 'Le genre et la mention « moins de 18 ans » ne se modifient plus. Pour une correction, contactez l’organisation.') : null,
    source.root, err, t.div({ class: 'actions-bar' }, btn));
  return t.div({}, ...stepHead(2, 'Profil'), t.h1({ style: { marginTop: '1.25rem' } }, 'Votre profil'), form);
}

export async function charter({ go }) {
  const c = await app.api.charter();
  const accept = t.input({ type: 'checkbox', name: 'accept', required: true }); const image = t.input({ type: 'checkbox', name: 'image' });
  const err = t.div({ class: 'field-error', role: 'alert', hidden: true }); const btn = t.button({ class: 'btn btn--success btn--block', type: 'submit' }, 'Terminer mon inscription');
  const form = t.form({ novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.hidden = true;
    if (!accept.checked) { err.textContent = 'Cochez la case pour accepter la charte d’égalité.'; err.hidden = false; accept.focus(); return; }
    await run(btn, async () => { await app.api.profile.acceptCharter(image.checked); toast('Inscription terminée. Bienvenue !', 'ok'); go('/equipe'); }, { error: (m) => { err.textContent = m; err.hidden = false; } });
  } },
    t.div({ class: 'callout', style: { marginTop: '1.1rem' } }, t.p(c.intro), t.ul({ style: { margin: '.8rem 0', paddingLeft: '1.3rem' } }, ...c.principles.map((x) => t.li(x))), t.a({ href: '/charte', target: '_blank', rel: 'noopener' }, 'Lire la charte complète')),
    t.label({ class: 'choice choice--box', style: { marginTop: '1.1rem' } }, accept, t.span(t.b('J’ai lu et j’accepte la charte d’égalité.')), t.span({ class: 'tag' }, '(obligatoire)')),
    t.div({ class: 'row-card row-card--paper stack', style: { display: 'block', marginTop: '1.1rem', '--gap': '.5rem' } },
      t.p(t.b('Droit à l’image'), t.span({ class: 'muted' }, ' (facultatif)')), t.label({ style: { display: 'flex', gap: '.9rem', alignItems: 'flex-start', cursor: 'pointer', marginTop: '.5rem' } }, image, t.span('J’autorise la publication de photos et de vidéos où j’apparais.')),
      t.p({ class: 'muted' }, 'Vous pouvez participer sans cocher cette case.')), err, t.div({ class: 'actions-bar' }, btn));
  accept.style.cssText = 'width:1.5rem;height:1.5rem;flex:none;accent-color:var(--violet)'; image.style.cssText = accept.style.cssText;
  return t.div({}, ...stepHead(3, 'Engagements'), t.h1({ style: { marginTop: '1.25rem' } }, c.title), form);
}
