import { app } from '../core/app.js';
import { t, star, icon } from '../core/dom.js';
import { run, toast } from '../core/ui.js';

const num = (n) => String(Math.round(Number(n) * 100) / 100).replace('.', ',');

export async function results() {
  const r = await app.api.results.mine();
  if (!r.published) return t.div({ class: 'center' }, t.p({ class: 'eyebrow', style: { textAlign: 'left' } }, 'Résultats'), star('star-art pop'), t.h1('Pas encore de résultats'),
    t.p({ class: 'muted', style: { marginTop: '1rem', fontSize: '1.1875rem' } }, 'Les notes restent invisibles tant que l’organisation n’a pas publié les résultats. Revenez ici après l’annonce.'));
  const stat = (label, value, cls = '') => t.div({ class: `stat ${cls}` }, t.span(label), t.b(value));
  const sel = r.decision === 'selected';
  return t.div({ class: 'stack', style: { '--gap': '1.1rem' } }, t.div({}, t.p({ class: 'eyebrow' }, r.activity), t.h1('Vos résultats')),
    r.decision ? t.div({ class: `callout`, style: sel ? { background: 'var(--green-tint)' } : {}, role: 'status' }, sel ? [t.b('Félicitations ! Votre équipe est retenue pour la formation en présentiel.'), t.p({ class: 'muted' }, 'Envoyez vos documents pour confirmer votre place.')] : t.span('Votre équipe n’est pas retenue cette fois. Merci d’avoir participé à Mixte-Tech !')) : t.div({ class: 'callout' }, 'La décision de sélection sera annoncée prochainement.'),
    stat('Votre note', r.took_test ? `${num(r.my_score)} / ${num(r.my_max)}` : '0 (test non passé)'),
    r.team_rank ? [stat(`Note de l’équipe${r.team_name ? ' « ' + r.team_name + ' »' : ''}`, num(r.team_score), 'stat--green'), stat('Rang de l’équipe', `${r.team_rank} sur ${r.team_count}`)] : t.p({ class: 'muted' }, 'Vous n’avez pas d’équipe classée.'),
    t.p({ class: 'hint' }, 'La note de l’équipe est la moyenne des quatre notes. Les notes individuelles de vos coéquipiers ne sont pas affichées.'),
    sel ? t.div({ class: 'actions-bar' }, t.a({ class: 'btn btn--success btn--block', href: '#/documents' }, 'Envoyer mes documents')) : null);
}

const DOC = { school_proof: ['Justificatif de scolarité', null], parental_authorization: ['Autorisation parentale', 'Si moins de 18 ans'], id_or_cmu: ['CNI ou carte CMU', 'Facultatif'] };
const BADGE = { null: ['À envoyer', 'badge--amber'], uploaded: ['Envoyé', ''], validated: ['Validé', 'badge--green'], refused: ['Refusé', 'badge--red'] };
const OK_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];

export async function documents({ refresh }) {
  const d = await app.api.documents.mine(); const max = app.cfg.maxUploadMb || 5;
  if (!d.eligible) return t.div({}, t.p({ class: 'eyebrow' }, 'Mes documents'), t.h1('Mes documents'), t.div({ class: 'callout', style: { marginTop: '1.1rem' } }, 'Cette page s’ouvre aux équipes sélectionnées, après la publication des résultats.'));
  const chosen = new Map(); const errors = {};
  const cards = d.items.map((it) => {
    const [title, tag] = DOC[it.kind]; const [bl, bc] = BADGE[it.status]; const input = t.input({ type: 'file', accept: OK_TYPES.join(','), id: 'file-' + it.kind, class: 'sr-only', tabindex: '-1' });
    const name = t.p({ class: 'hint', hidden: true }); const err = t.div({ class: 'field-error', role: 'alert', hidden: true });
    const pick = t.button({ class: 'btn btn--ghost btn--block', type: 'button', disabled: it.status === 'validated', onclick: () => input.click() }, it.status === 'validated' ? 'Document validé' : 'Choisir un fichier');
    input.addEventListener('change', () => {
      const f = input.files[0]; err.hidden = true; if (!f) return;
      if (!OK_TYPES.includes(f.type)) { err.textContent = 'Format refusé : envoyez un PDF, un JPEG ou un PNG.'; err.hidden = false; input.value = ''; return; }
      if (f.size > max * 1048576) { err.textContent = `Fichier trop volumineux : ${max} Mo au maximum.`; err.hidden = false; input.value = ''; return; }
      chosen.set(it.kind, f); name.hidden = false; name.textContent = `${f.name} (${(f.size / 1048576).toFixed(1).replace('.', ',')} Mo)`; pick.textContent = 'Changer de fichier';
    });
    errors[it.kind] = err;
    return t.div({ class: 'card stack', style: { '--gap': '.7rem', boxShadow: 'none' } }, t.div({ class: 'row-actions', style: { margin: 0, justifyContent: 'space-between', alignItems: 'center' } }, t.b({ style: { fontSize: '1.125rem' } }, title),
      t.span({ class: `badge badge--sm ${bc}`.trim() }, tag && !it.status ? tag : bl)),
      it.kind === 'parental_authorization' ? t.a({ href: '/fiche-autorisation-parentale.pdf', download: '' }, 'Télécharger la fiche vierge à imprimer et faire signer') : null,
      it.status === 'refused' ? t.div({ class: 'field-error' }, `Refusé : ${it.refusal_reason || 'document non conforme'}. Envoyez-en un nouveau.`) : null, input, pick, name, err);
  });
  const btn = t.button({ class: 'btn btn--success btn--block', type: 'button', onclick: () => run(btn, async () => {
    if (!chosen.size) return toast('Choisissez au moins un fichier.', 'error');
    let fail = 0;
    for (const [kind, file] of chosen) { try { await app.api.documents.upload(kind, file); chosen.delete(kind); } catch (e) { fail++; const { explain } = await import('../core/errors.js'); errors[kind].textContent = explain(e); errors[kind].hidden = false; } }
    if (!fail) { toast('Documents envoyés.', 'ok'); refresh(); }
  }) }, 'Envoyer');
  return t.div({ class: 'stack', style: { '--gap': '1rem' } }, t.div({}, t.p({ class: 'eyebrow' }, 'Équipe sélectionnée'), t.h1('Mes documents')),
    t.p({ class: 'muted', style: { fontSize: '1.1875rem' } }, 'Envoyez ces documents en PDF, JPEG ou PNG. Ils ne sont visibles que de l’organisation.'), ...cards,
    t.p({ class: 'hint' }, `La CNI ou la carte CMU est facultative. Taille maximale : ${max} Mo. Les fichiers sont supprimés automatiquement après la période de conservation.`), t.div({ class: 'actions-bar' }, btn));
}
