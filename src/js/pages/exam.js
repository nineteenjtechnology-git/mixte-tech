import { app } from '../core/app.js';
import { t, star, icon } from '../core/dom.js';
import { run, toast, confirmDialog } from '../core/ui.js';
import { clock, fmtDay, fmtTime, fmtDate, fmtDuration } from '../core/format.js';

const sameDay = (a, b) => fmtDate(a) === fmtDate(b);
const windowText = (s) => (sameDay(s.starts_at, s.ends_at) ? `Ouvert le ${fmtDay(s.starts_at)}, de ${fmtTime(s.starts_at)} à ${fmtTime(s.ends_at)}` : `Ouvert du ${fmtDay(s.starts_at)}, ${fmtTime(s.starts_at)}, au ${fmtDay(s.ends_at)}, ${fmtTime(s.ends_at)}`);

export async function intro({ go }) {
  const s = await app.api.test.status();
  const head = [t.p({ class: 'eyebrow' }, 'Test d’entrée'), t.h1('Avant de commencer')];
  if (s.state === 'none') return t.div({}, ...head, t.div({ class: 'callout', style: { marginTop: '1.1rem' } }, 'Aucun test n’est programmé pour le moment. Les dates seront annoncées sur le site et dans votre espace.'));
  const a = s.activity; const slot = s.slot;
  const lines = t.div({ class: 'stack', style: { '--gap': '.8rem', marginTop: '1rem' } },
    t.p(t.b('Durée : '), `${fmtDuration(a.max_duration_minutes)}, chronomètre géré par le serveur.`),
    t.p(t.b('Tentative : '), a.max_attempts === 1 ? 'une seule.' : `${a.max_attempts} au maximum.`),
    t.p(t.b('Enregistrement : '), 'vos réponses sont sauvegardées à chaque réponse. Si votre connexion se coupe, reprenez là où vous étiez : le chronomètre continue.'),
    t.p(t.b('Interdit : '), 'copier-coller, impression, capture d’écran.'));
  const callout = slot ? t.div({ class: 'callout', style: { marginTop: '1.1rem' } }, t.b(windowText(slot)), slot.kind === 'makeup' ? t.p({ class: 'muted' }, 'Session de rattrapage accordée par l’organisation.') : null) : null;
  if (s.state === 'done') return t.div({}, ...head, t.div({ class: 'callout', style: { marginTop: '1.1rem' } }, t.b('Votre tentative est enregistrée.'), t.p({ class: 'muted' }, s.results_published ? 'Les résultats sont publiés.' : 'Les résultats seront publiés par l’organisation.')),
    s.results_published ? t.div({ class: 'actions-bar' }, t.a({ class: 'btn btn--block', href: '#/resultats' }, 'Voir mes résultats')) : null);
  if (s.state === 'closed') return t.div({}, ...head, callout, t.div({ class: 'callout', style: { marginTop: '1.1rem' } }, 'Le test est fermé. Si vous avez manqué la session pour un motif valable, écrivez à l’organisation pour demander un rattrapage.'));
  const check = t.input({ type: 'checkbox', name: 'alone' }); check.style.cssText = 'width:1.5rem;height:1.5rem;flex:none;accent-color:var(--violet)';
  const resume = s.state === 'in_progress'; const open = s.state === 'open' || resume;
  const btn = t.button({ class: 'btn btn--block', type: 'button', disabled: !open || (!resume), onclick: () => run(btn, async () => { if (!resume) await app.api.test.start(a.id); go('/test/passage'); }) }, resume ? 'Reprendre le test' : open ? 'Démarrer le test' : 'Le test n’est pas encore ouvert');
  check.addEventListener('change', () => { btn.disabled = !check.checked; });
  return t.div({ style: { display: 'flex', flexDirection: 'column', flex: 1 } }, ...head, callout, lines,
    open && !resume ? t.label({ class: 'choice choice--box', style: { marginTop: '1.25rem' } }, check, t.b('Je passe ce test seul(e), sans aide.')) : null,
    resume ? t.div({ class: 'alert', style: { marginTop: '1.25rem' } }, 'Une tentative est en cours : le chronomètre continue de tourner.') : null,
    t.div({ style: { flex: 1 } }), t.div({ class: 'actions-bar' }, btn));
}

export async function passage({ go }) {
  const s = await app.api.test.status();
  if (!s.activity || s.state !== 'in_progress') { go('/test'); return t.div(); }
  const st = await app.api.test.attempt(s.activity.id);
  if (!st || st.status !== 'in_progress') { go('/test'); return t.div(); }
  return runner(st, go);
}

function runner(st, go) {
  const Q = st.questions; const N = Q.length; let idx = 0;
  const store = `mt-att-${st.id}`; const server = Object.fromEntries(Q.filter((q) => q.answer).map((q) => [q.id, q.answer]));
  const answers = { ...server, ...JSON.parse(localStorage.getItem(store) || '{}') };
  const pending = new Map(Object.entries(answers).filter(([k, v]) => server[k] !== v));
  const persist = () => localStorage.setItem(store, JSON.stringify(answers));
  let offset = Date.parse(st.server_now) - Date.now(); let ends = Date.parse(st.ends_at); let finished = false; let delay = 2000; let retry; let flushing = false;
  const timer = t.span({ class: 'timer', role: 'timer', 'aria-label': 'Temps restant' }, clock((ends - Date.now() - offset) / 1000));
  const live = t.p({ class: 'sr-only', 'aria-live': 'polite' });
  const status = t.p({ class: 'ok-line', role: 'status' });
  const body = t.div(); const nav = t.div({ class: 'actions-bar' });
  const remaining = () => (ends - (Date.now() + offset)) / 1000;

  const setStatus = (kind) => {
    status.className = 'ok-line'; status.replaceChildren();
    if (kind === 'saved') status.append(icon('check', 20), 'Réponse enregistrée');
    else if (kind === 'saving') { status.style.color = 'var(--muted)'; status.append('Enregistrement…'); }
    else if (kind === 'offline') { status.className = 'alert alert--warn'; status.append('Connexion instable : votre réponse est gardée et sera envoyée dès le retour du réseau.'); }
    if (kind !== 'saving') status.style.color = '';
  };
  async function flush() {
    if (flushing || finished) return; flushing = true;
    try {
      for (const [qid, cid] of [...pending]) {
        const r = await app.api.test.save(st.id, qid, cid);
        if (!r.ok) { flushing = false; return end(true); }
        if (pending.get(qid) === cid) pending.delete(qid);
        offset = Date.parse(r.server_now) - Date.now(); ends = Date.parse(r.ends_at);
      }
      delay = 2000; setStatus(answers[Q[idx].id] ? 'saved' : '');
    } catch { setStatus('offline'); clearTimeout(retry); retry = setTimeout(flush, delay); delay = Math.min(delay * 2, 30000); }
    finally { flushing = false; }
  }
  const answered = () => Q.filter((q) => answers[q.id]).length;

  function paint() {
    const q = Q[idx]; const group = t.fieldset({ style: { border: 0, padding: 0, margin: 0, minWidth: 0 } }, t.legend({ class: 'sr-only' }, q.statement),
      t.div({ class: 'choices' }, ...q.choices.map((c) => t.label({ class: 'choice' }, t.input({ type: 'radio', name: 'q' + q.id, value: c.id, checked: answers[q.id] === c.id,
        onchange: () => { answers[q.id] = c.id; pending.set(q.id, c.id); persist(); setStatus('saving'); flush(); } }), t.span(c.label)))));
    body.replaceChildren(t.div({ class: 'q-enter' }, t.p({ class: 'step' }, `Tentative ${st.attempt_no} sur ${st.max_attempts} · Question ${idx + 1} sur ${N}`),
      t.div({ class: 'progress', style: { '--p': `${((idx + 1) / N) * 100}%`, marginTop: '.6rem' }, role: 'progressbar', 'aria-valuemin': 1, 'aria-valuemax': N, 'aria-valuenow': idx + 1, 'aria-label': 'Progression' }, t.i()),
      t.p({ style: { marginTop: '1rem' } }, t.span({ class: 'badge' }, `Niveau ${q.level} · ${q.points} point${q.points > 1 ? 's' : ''}`)), t.h1({ class: 'question', tabindex: '-1' }, q.statement), group, status));
    setStatus(answers[q.id] ? (pending.has(q.id) ? 'saving' : 'saved') : '');
    prev.disabled = idx === 0; next.disabled = idx === N - 1;
  }
  const go2 = (d) => { idx = Math.min(N - 1, Math.max(0, idx + d)); paint(); window.scrollTo({ top: 0 }); };
  const prev = t.button({ class: 'btn btn--ghost', type: 'button', onclick: () => go2(-1) }, 'Précédent');
  const next = t.button({ class: 'btn', type: 'button', onclick: () => go2(1) }, 'Suivant');
  const submit = t.button({ class: 'btn btn--success btn--block', type: 'button', onclick: async () => {
    const missing = N - answered();
    const ok = await confirmDialog({ title: 'Terminer et soumettre ?', body: t.p(missing ? `Il vous reste ${missing} question${missing > 1 ? 's' : ''} sans réponse. ` : 'Vous avez répondu à toutes les questions. ', 'Après l’envoi, vous ne pourrez plus modifier vos réponses.'), confirm: 'Soumettre', cancel: 'Continuer le test' });
    if (ok) end(false);
  } }, 'Terminer et soumettre');
  nav.append(t.div({ class: 'actions-bar--row', style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.9rem' } }, prev, next), submit);

  async function end(auto) {
    if (finished) return; finished = true; clearInterval(tick); clearTimeout(retry); cleanup();
    root.replaceChildren(t.div({ class: 'center', role: 'status' }, star('star-art pop'), t.h1(auto ? 'Temps écoulé' : 'Envoi en cours…'), t.p({ class: 'muted', style: { marginTop: '1rem' } }, 'Merci de patienter, nous enregistrons vos réponses.')));
    try {
      for (const [qid, cid] of [...pending]) { try { const r = await app.api.test.save(st.id, qid, cid); if (r.ok) pending.delete(qid); } catch { break; } }
      await app.api.test.submit(st.id); localStorage.removeItem(store);
      root.replaceChildren(t.div({ class: 'center grow', style: { flex: 1 } }, star('star-art pop'), t.h1('Tentative enregistrée'),
        t.p({ class: 'muted', style: { marginTop: '1rem', fontSize: '1.1875rem' } }, 'Merci ! Vos réponses ont été envoyées. Les résultats seront publiés par l’organisation.'), t.div({ class: 'actions-bar' }, t.a({ class: 'btn btn--block', href: '#/equipe' }, 'Retour à mon équipe'))));
    } catch {
      finished = false;
      root.replaceChildren(t.div({ class: 'stack', role: 'alert' }, t.h1('Envoi impossible pour le moment'), t.p({ class: 'muted' }, 'Votre connexion semble coupée. Vos réponses sont gardées sur cet appareil. Le serveur soumet de toute façon la tentative à l’heure de fin.'),
        t.button({ class: 'btn btn--block', onclick: () => end(auto) }, 'Réessayer l’envoi')));
    }
  }
  // Dissuasion (pas une garantie) : copier-coller, menu contextuel, impression, quitter l'onglet sont signalés à l'organisation.
  const last = {}; const log = (kind) => { const n = Date.now(); if (n - (last[kind] || 0) > 8000) { last[kind] = n; app.api.test.event(st.id, kind); } };
  const stop = (kind) => (e) => { if (e.target.closest?.('input,textarea')) return; e.preventDefault(); log(kind); };
  const onKey = (e) => { if ((e.ctrlKey || e.metaKey) && ['p', 's', 'u'].includes(e.key.toLowerCase())) { e.preventDefault(); log('print'); } if (e.key === 'PrintScreen') { navigator.clipboard?.writeText?.('Capture d’écran interdite'); log('print'); } };
  const vis = () => log(document.hidden ? 'hidden' : 'visible');
  const handlers = [['copy', stop('copy')], ['cut', stop('copy')], ['paste', stop('copy')], ['contextmenu', stop('copy')], ['dragstart', stop('copy')], ['selectstart', stop('copy')], ['keydown', onKey], ['keyup', onKey], ['beforeprint', () => log('print')], ['visibilitychange', vis], ['online', flush], ['offline', () => log('offline')]];
  handlers.forEach(([e, f]) => document.addEventListener(e, f)); document.body.classList.add('no-print', 'in-test');
  function cleanup() { handlers.forEach(([e, f]) => document.removeEventListener(e, f)); document.body.classList.remove('no-print', 'in-test'); }
  document.addEventListener('route', () => { clearInterval(tick); clearTimeout(retry); cleanup(); }, { once: true });

  const announce = new Set();
  const tick = setInterval(() => {
    const r = remaining(); timer.textContent = clock(r); timer.dataset.level = r <= 60 ? 'danger' : r <= 300 ? 'warn' : '';
    for (const [sec, txt] of [[600, 'Il reste 10 minutes.'], [300, 'Il reste 5 minutes.'], [60, 'Il reste une minute.']]) if (r <= sec && !announce.has(sec)) { announce.add(sec); live.textContent = txt; }
    if (r <= 0) end(true);
  }, 1000);
  const root = t.div({ class: 'nosel', style: { display: 'flex', flexDirection: 'column', flex: 1 } }, t.div({ class: 'test-top' }, t.b('Test d’entrée'), timer), live, body, t.div({ style: { flex: 1 } }), nav);
  paint(); if (pending.size) { setStatus('saving'); flush(); }
  return root;
}
