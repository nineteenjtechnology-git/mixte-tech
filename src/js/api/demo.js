// Mode démonstration : mêmes réponses que Supabase, données gardées dans ce navigateur (localStorage).
// Les règles viennent de rules.js, les mêmes que celles des fonctions SQL. Sert à présenter et à recetter l'interface.
import { canJoin, countBy, freeSlots, teamState, newCode, normalizeCode, rankTeams, drawQuestions, isFinished, averageAttempts, TEAM_SIZE, isPhone, cleanPhone, passwordError } from './rules.js';
import BANK from '../../../data/demo-questions.json';
import CHARTER from '../../../data/charter-v1.json';

const KEY = 'mixte-demo-v3';
const H = 3600e3; const D = 24 * H;
const uid = () => crypto.randomUUID();
import { DEMO_PASSWORD } from './demo-info.js';

function seed() {
  const t0 = Date.now(); const id = uid;
  const institutions = [['UVCI', 'UVCI', true, true], ['UPB', 'UPB', true, false], ['IIPEA', 'IIPEA', true, false], ['IUIA', 'IUIA', true, false], ['Établissement de démonstration', 'Démo', false, false]]
    .map(([name, short_name, is_partner, is_distance]) => ({ id: id(), name, short_name, is_partner, is_distance, is_public: null, is_active: true }));
  const localities = ['Abobo', 'Adjamé', 'Anyama', 'Attécoubé', 'Bingerville', 'Cocody', 'Koumassi', 'Marcory', 'Plateau', 'Port-Bouët', 'Songon', 'Treichville', 'Yopougon', 'Dabou', 'Grand-Bassam', 'Jacqueville'].map((name) => ({ id: id(), name, is_eligible: true }));
  const base = { field_of_study: 'Informatique', level: 'L2', locality_id: localities[5].id, is_minor: false };
  const mk = (email, role, last, first, gender, inst, extra = {}) => ({ id: id(), email, password: DEMO_PASSWORD, role, institutionId: role === 'delegate' ? institutions[0].id : null, verified: true, charter: true, imageRights: false,
    profile: { last_name: last, first_names: first, phone: '+2250700000000', gender, institution_id: inst, ...base, ...extra } });
  const staff = [mk('admin@demo.mixte-tech', 'super_admin', 'Démo', 'Administratrice', 'F', institutions[0].id), mk('inscriptions@demo.mixte-tech', 'registration_manager', 'Démo', 'Inscriptions', 'M', institutions[0].id),
    mk('activites@demo.mixte-tech', 'activity_manager', 'Démo', 'Activités', 'F', institutions[0].id), mk('activites2@demo.mixte-tech', 'activity_manager', 'Démo', 'Relecteur', 'M', institutions[0].id),
    mk('contenu@demo.mixte-tech', 'content_manager', 'Démo', 'Contenu', 'F', institutions[0].id), mk('delegue@demo.mixte-tech', 'delegate', 'Démo', 'Délégué', 'M', institutions[0].id)];
  const names = [['Koné', 'Awa', 'F'], ['Traoré', 'Ibrahim', 'M'], ['Kouassi', 'Marie', 'F'], ['Yao', 'Jean', 'M'], ['N’Guessan', 'Fatou', 'F'], ['Bamba', 'Seydou', 'M'], ['Diallo', 'Aminata', 'F'], ['Koffi', 'Paul', 'M'],
    ['Ouattara', 'Salimata', 'F'], ['Konan', 'Yves', 'M'], ['Coulibaly', 'Mariam', 'F'], ['Soro', 'Mamadou', 'M'], ['Aka', 'Estelle', 'F'], ['Zadi', 'Olivier', 'M'], ['Gnahoré', 'Sarah', 'F'], ['Doumbia', 'Kevin', 'M']];
  const people = names.map(([l, f, g], i) => mk(`${f.toLowerCase()}.${l.normalize('NFD').toLowerCase().replace(/[^a-z]/g, '')}@demo.mixte-tech`, 'participant', l, f, g, institutions[i % 3].id, i === 13 ? { is_minor: true } : {}));
  const team = (name, idx, code) => ({ id: id(), name, captainId: people[idx[0]].id, code, locked: false, members: idx.map((i) => ({ userId: people[i].id, gender: people[i].profile.gender, at: t0 - D })) });
  const teams = [team('Les Pionniers', [0, 4, 1, 3], 'K7M2-9QXA'), team('Code Rouge', [6, 8, 5, 7], 'R3TD-4WPN'), team('Les Lucioles', [10, 9, 11], 'B6HF-2YCZ')];
  const questions = BANK.map((q) => { const choices = q.opts.map((label) => ({ id: id(), label })); return { id: id(), statement: q.q, category: q.cat, level: q.lvl, points: q.lvl, status: 'approved', author: 'Équipe pédagogique (démo)', reviewer: 'Relecteur (démo)', note: null, choices, correct: q.ok }; });
  const act = { id: id(), title: 'Test d’entrée', status: 'published', opens: t0 - H, closes: t0 + 5 * H, duration: 60, attempts: 1, easy: 3, medium: 2, hard: 1, main: { start: t0 - H, end: t0 + 4 * H }, makeup: { start: t0 + 2 * D, end: t0 + 2 * D + 3 * H }, resultsAt: null, createdAt: t0 };
  const fin = (u, score, duration) => ({ id: id(), activityId: act.id, userId: u.id, no: 1, startedAt: t0 - 2 * H, endsAt: t0 - H, submittedAt: t0 - 2 * H + duration * 1000, status: 'submitted', score, duration, questions: [], answers: {} });
  const attempts = [[0, 10, 1500], [4, 9, 1700], [1, 7, 1400], [3, 4, 1900], [6, 8, 1600], [8, 8, 1650], [5, 6, 1800]].map(([i, s, d]) => fin(people[i], s, d));
  return { v: 2, session: null, seq: 100, auditSeq: 0, edition: { id: id(), name: 'Mixte-Tech, première édition', opens: t0 - 2 * D, closes: t0 + 30 * D, selectionSize: 10, retention: 6, endsOn: null }, checks: {}, institutions, localities,
    levels: [['L1', 'Licence 1'], ['L2', 'Licence 2'], ['L3', 'Licence 3'], ['M1', 'Master 1'], ['M2', 'Master 2'], ['BTS', 'BTS ou équivalent'], ['AUTRE', 'Autre']].map(([code, label]) => ({ code, label })),
    sources: [['flyer', 'Un prospectus distribué sur mon campus'], ['delegate', 'Un délégué de mon université'], ['social', 'Les réseaux sociaux'], ['friend', 'Un ami ou un camarade'], ['teacher', 'Un enseignant'], ['other', 'Autre']].map(([code, label]) => ({ code, label })),
    users: [...staff, ...people], teams, questions, activities: [act], attempts, makeups: [], results: [], decisions: {}, codeFails: {}, listeners: [],
    documents: [{ id: id(), userId: people[0].id, kind: 'school_proof', status: 'uploaded', reason: null, at: t0 - H }, { id: id(), userId: people[13].id, kind: 'parental_authorization', status: 'uploaded', reason: null, at: t0 - 2 * H }],
    announcements: [{ id: id(), title: 'Bienvenue sur Mixte-Tech', body: 'Formez votre équipe de quatre (deux filles, deux garçons) avant la clôture des inscriptions.', audience: 'participants', published_at: iso(t0 - D), created_at: iso(t0 - D) }],
    notifications: [], caravan: { allocated: 200, distributed: 120, actions: [{ id: id(), date: iso(t0 - 6 * D).slice(0, 10), place: 'Amphi A, campus 1', reached: 85 }, { id: id(), date: iso(t0 - 3 * D).slice(0, 10), place: 'Bibliothèque centrale', reached: 40 }] }, audit: [] };
}
function iso(n) { return n == null ? null : new Date(n).toISOString(); }
function load() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s?.v === 2) return s; } catch { /* données absentes ou corrompues */ } return seed(); }

export function createApi() {
  let st = load();
  const persist = () => { st.listeners = []; localStorage.setItem(KEY, JSON.stringify(st)); };
  const listeners = new Set();
  const fail = (code) => { throw new Error('mt:' + code); };
  const U = (id) => st.users.find((u) => u.id === id);
  const me = () => U(st.session);
  const need = (...r) => { if (!me() || !r.includes(me().role)) fail('forbidden'); };
  const out = (v) => new Promise((res) => setTimeout(() => { persist(); res(v === undefined ? undefined : structuredClone(v)); }, 35));
  const label = (u) => [u.profile.last_name, u.profile.first_names].filter(Boolean).join(' ') || u.email;
  const log = (action, entity, meta) => st.audit.unshift({ id: ++st.auditSeq, at: iso(Date.now()), actor_label: me() ? label(me()) : null, actor_role: me()?.role || null, action, entity, meta: meta || null });
  const complete = (p) => ['last_name', 'first_names', 'phone', 'gender', 'institution_id', 'field_of_study', 'level', 'locality_id'].every((k) => p[k]);
  const teamOf = (uidv = st.session) => st.teams.find((t) => t.members.some((m) => m.userId === uidv));
  const regOpen = () => Date.now() >= st.edition.opens && Date.now() < st.edition.closes;
  const isLocked = (t) => t.locked || Date.now() >= st.edition.closes;
  const notify = (userId, kind, body) => st.notifications.unshift({ id: uid(), userId, kind, body, read_at: null, created_at: iso(Date.now()) });
  const activityOf = (status) => [...st.activities].filter((a) => (status ? status.includes(a.status) : a.status !== 'draft')).sort((a, b) => b.createdAt - a.createdAt)[0];

  function teamView(t) {
    const c = t.captainId === st.session; const free = freeSlots(t.members);
    return { id: t.id, name: t.name, status: teamState(t.members.length, isLocked(t)), team_size: TEAM_SIZE, locked: isLocked(t), is_captain: c,
      members: t.members.map((m) => ({ user_id: m.userId, name: label(U(m.userId)), gender: m.gender, is_captain: m.userId === t.captainId, is_me: m.userId === st.session })).sort((a, b) => b.is_captain - a.is_captain),
      free, code: c ? t.code : null, code_active: c ? t.codeActive !== false : null };
  }
  function drop(t, userId) {
    t.members = t.members.filter((m) => m.userId !== userId);
    if (!t.members.length) { st.teams = st.teams.filter((x) => x !== t); return; }
    if (t.captainId === userId) t.captainId = [...t.members].sort((a, b) => a.at - b.at)[0].userId;
  }
  function gate() {
    const u = me(); if (!u) fail('forbidden');
    if (!complete(u.profile)) fail('profile_incomplete'); if (!u.charter) fail('charter_required');
    return u;
  }
  // Soumission de secours : toute tentative dont l'heure de fin est passée est soumise.
  function autoSubmit() { for (const a of st.attempts) if (a.status === 'in_progress' && a.endsAt < Date.now()) finish(a, 'auto_submitted'); }
  function finish(a, status) {
    const q = (id) => st.questions.find((x) => x.id === id);
    const end = Math.min(Date.now(), a.endsAt);
    a.score = a.questions.reduce((s, x) => { const qq = q(x.id); return s + (qq && a.answers[x.id] === qq.choices[qq.correct].id ? x.points : 0); }, 0);
    a.status = status; a.submittedAt = end; a.duration = Math.max(0, Math.floor((end - a.startedAt) / 1000));
  }
  const slotFor = (act, userId) => {
    if (Date.now() >= act.main.start && Date.now() < act.main.end) return 'main';
    if (act.makeup && Date.now() >= act.makeup.start && Date.now() < act.makeup.end && st.makeups.some((m) => m.activityId === act.id && m.userId === userId)) return 'makeup';
    return null;
  };
  const attemptState = (a) => { const act = st.activities.find((x) => x.id === a.activityId);
    return { id: a.id, activity_id: a.activityId, status: a.status, attempt_no: a.no, max_attempts: act.attempts, started_at: iso(a.startedAt), ends_at: iso(a.endsAt), server_now: iso(Date.now()),
      questions: a.status !== 'in_progress' ? [] : a.questions.map((x, i) => { const q = st.questions.find((y) => y.id === x.id); return { position: i + 1, id: q.id, statement: q.statement, level: q.level, points: x.points, category: q.category, choices: q.choices.map((c) => ({ id: c.id, label: c.label })), answer: a.answers[q.id] || null }; }) }; };
  const isSelected = (userId) => { const t = teamOf(userId); const d = t && st.decisions[t.id]; const act = d && st.activities.find((a) => a.id === d.activityId); return !!(d?.decision === 'selected' && act?.status === 'results_published'); };
  const person = (u) => ({ id: u.id, last_name: u.profile.last_name, first_names: u.profile.first_names, email: u.email, phone: u.profile.phone, gender: u.profile.gender, is_minor: !!u.profile.is_minor, completed_at: complete(u.profile) ? iso(Date.now()) : null,
    institution: st.institutions.find((i) => i.id === u.profile.institution_id)?.name || null, locality: st.localities.find((l) => l.id === u.profile.locality_id)?.name || null, team_id: teamOf(u.id)?.id || null, team_name: teamOf(u.id)?.name || null, charter_accepted: !!u.charter });
  const adminTeam = (t) => { const c = countBy(t.members); const d = st.decisions[t.id];
    const k = st.checks[t.id]; return { id: t.id, name: t.name, status: teamState(t.members.length, isLocked(t)), locked: isLocked(t), captain: label(U(t.captainId)), members: t.members.length, girls: c.F, boys: c.M, decision: d?.decision || null, eligibility_ok: k?.eligibility ?? null, charter_ok: k?.charter ?? null, fraud_ok: k?.fraud ?? null, note: k?.note || null }; };
  const lockedAct = (a) => a.status !== 'draft' && Date.now() >= a.opens;
  const actView = (a) => ({ id: a.id, title: a.title, status: a.status, opens_at: iso(a.opens), closes_at: iso(a.closes), max_duration_minutes: a.duration, max_attempts: a.attempts, easy_count: a.easy, medium_count: a.medium, hard_count: a.hard, locked: lockedAct(a),
    main: a.main ? { starts_at: iso(a.main.start), ends_at: iso(a.main.end) } : null, makeup: a.makeup ? { starts_at: iso(a.makeup.start), ends_at: iso(a.makeup.end) } : null });
  const candidates = (act) => (Date.now() < act.main.end ? [] : st.teams.flatMap((t) => t.members.map((m) => ({ m, t }))).filter(({ m }) => !st.attempts.some((a) => a.activityId === act.id && a.userId === m.userId && a.status !== 'cancelled'))
    .map(({ m, t }) => ({ user_id: m.userId, name: label(U(m.userId)), email: U(m.userId).email, team: t.name, granted: st.makeups.some((x) => x.activityId === act.id && x.userId === m.userId) })));
  const compute = (act) => {
    const rows = rankTeams(st.teams.map((t) => ({ id: t.id, members: t.members.map((m) => st.attempts.filter((a) => a.activityId === act.id && a.userId === m.userId && a.status !== 'cancelled')) })), act.duration * 60);
    st.results = st.results.filter((r) => r.activityId !== act.id).concat(rows.map((r) => ({ activityId: act.id, teamId: r.id, score: r.score, duration: r.duration, rank: r.rank })));
    return rows.length;
  };

  const auth = {
    async session() { const u = me(); return out(u ? { user: { id: u.id, email: u.email }, role: u.role, institutionId: u.institutionId } : null); },
    async signUp({ email, password }) {
      email = String(email).trim().toLowerCase();
      if (passwordError(password)) throw new Error('Password should be at least 10');
      if (st.users.some((u) => u.email === email)) throw new Error('mt:account_exists');
      st.users.push({ id: uid(), email, password, role: 'participant', institutionId: null, verified: false, charter: false, imageRights: false, profile: { is_minor: false } });
      return out({ needsVerification: true });
    },
    // Démonstration seulement : simule le clic sur le lien reçu par e-mail.
    async demoVerify(email) { const u = st.users.find((x) => x.email === String(email).toLowerCase()); if (u) { u.verified = true; st.session = u.id; } return out(true); },
    async signIn({ email, password }) {
      const u = st.users.find((x) => x.email === String(email).trim().toLowerCase());
      if (!u || u.password !== password) throw new Error('Invalid login credentials');
      if (!u.verified) throw new Error('Email not confirmed');
      st.session = u.id; return out();
    },
    async signInGoogle() {
      let u = st.users.find((x) => x.email === 'etudiante.google@demo.mixte-tech');
      if (!u) { u = { id: uid(), email: 'etudiante.google@demo.mixte-tech', password: DEMO_PASSWORD, role: 'participant', institutionId: null, verified: true, charter: false, imageRights: false, profile: { is_minor: false } }; st.users.push(u); }
      st.session = u.id; return out();
    },
    async demoLogin(email) { const u = st.users.find((x) => x.email === email); if (!u) throw new Error('Compte de démonstration introuvable : réinitialisez la démo.'); st.session = u.id; return out(); },
    async signOut() { st.session = null; persist(); listeners.forEach((cb) => cb('SIGNED_OUT')); },
    async resend() { return out(); }, async reset() { return out(); },
    async updatePassword(pw) { if (passwordError(pw)) throw new Error('Password should be at least 10'); me().password = pw; return out(); },
    async refresh() { return auth.session(); },
    async mfaState() { return { ok: true, current: 'aal2', next: 'aal2', verifiedFactorId: 'demo' }; },
    onChange(cb) { listeners.add(cb); },
  };

  return {
    auth,
    demoReset() { localStorage.removeItem(KEY); location.href = '/app/#/connexion'; location.reload(); },
    async lookups() { return out({ institutions: st.institutions.filter((i) => i.is_active), localities: st.localities.filter((l) => l.is_eligible), levels: st.levels, sources: st.sources }); },
    async charter() { return out({ id: 'c1', version: CHARTER.version, title: CHARTER.title, intro: CHARTER.intro, principles: CHARTER.principles }); },
    profile: {
      async get() { const u = me(); return out({ ...u.profile, id: u.id, email: u.email, completed: complete(u.profile), charter_accepted: u.charter }); },
      async save(v) {
        const u = me(); const p = u.profile; const done = complete(p); if (v.referral && p.referral) delete v.referral;
        if (done && v.gender !== p.gender) fail('gender_locked'); if (done && !!v.is_minor !== !!p.is_minor) fail('minor_locked');
        if (v.phone && !isPhone(v.phone)) throw new Error('check constraint phone');
        Object.assign(p, v, { phone: v.phone ? cleanPhone(v.phone) : p.phone }); return out();
      },
      async acceptCharter(imageRights) { const u = me(); if (!complete(u.profile)) fail('profile_incomplete'); u.charter = true; u.imageRights = !!imageRights; return out({ ok: true }); },
    },
    team: {
      async mine() { const t = teamOf(); return out(t ? teamView(t) : null); },
      async create(name) {
        const u = gate(); if (!regOpen()) fail('registration_closed'); if (teamOf()) fail('already_in_team');
        name = String(name || '').replace(/\s+/g, ' ').trim(); if (name.length < 3 || name.length > 40) fail('invalid_name');
        if (st.teams.some((t) => t.name.toLowerCase() === name.toLowerCase())) fail('name_taken');
        const t = { id: uid(), name, captainId: u.id, code: newCode(), locked: false, members: [{ userId: u.id, gender: u.profile.gender, at: Date.now() }] };
        st.teams.push(t); log('team.create', name); return out(teamView(t));
      },
      async join(code) {
        const u = gate(); if (!regOpen()) return out({ ok: false, error: 'registration_closed' }); if (teamOf()) return out({ ok: false, error: 'already_in_team' });
        const fails = (st.codeFails[u.id] || []).filter((x) => x > Date.now() - 15 * 60e3); st.codeFails[u.id] = fails;
        if (fails.length >= 5) return out({ ok: false, error: 'too_many_attempts' });
        const raw = normalizeCode(code); const t = st.teams.find((x) => normalizeCode(x.code) === raw);
        if (!t || isLocked(t) || t.codeActive === false) { fails.push(Date.now()); return out({ ok: false, error: 'invalid_code' }); }
        const c = canJoin(t.members, u.profile.gender); if (!c.ok) return out(c);
        t.members.push({ userId: u.id, gender: u.profile.gender, at: Date.now() }); log('team.join', t.name);
        return out({ ok: true, team: teamView(t) });
      },
      async remove(userId) {
        const t = teamOf(); if (!t) fail('no_team'); if (t.captainId !== st.session) fail('forbidden'); if (isLocked(t)) fail('team_locked'); if (userId === st.session) fail('cannot_remove_captain');
        if (!t.members.some((m) => m.userId === userId)) fail('not_member');
        drop(t, userId); notify(userId, 'team.removed', `Le capitaine de l’équipe « ${t.name} » vous a retiré de l’équipe.`); log('team.remove_member', t.name); return out(teamView(t));
      },
      async leave() { const t = teamOf(); if (!t) fail('no_team'); if (isLocked(t)) fail('team_locked'); drop(t, st.session); return out({ ok: true }); },
      async dissolve() { const t = teamOf(); if (!t) fail('no_team'); if (t.captainId !== st.session) fail('forbidden'); if (isLocked(t)) fail('team_locked'); st.teams = st.teams.filter((x) => x !== t); log('team.dissolve', t.name); return out({ ok: true }); },
      async regenerateCode() { const t = teamOf(); if (!t || t.captainId !== st.session) fail('forbidden'); t.code = newCode(); t.codeActive = true; return out(teamView(t)); },
      async setCodeActive(active) { const t = teamOf(); if (!t || t.captainId !== st.session) fail('forbidden'); t.codeActive = !!active; return out(teamView(t)); },
    },
    test: {
      async status() {
        autoSubmit(); const act = activityOf(['published', 'results_published']); if (!act) return out({ state: 'none', server_now: iso(Date.now()) });
        const mine = st.attempts.filter((a) => a.activityId === act.id && a.userId === st.session && a.status !== 'cancelled').sort((a, b) => b.no - a.no);
        const slot = slotFor(act, st.session); const authz = st.makeups.some((m) => m.activityId === act.id && m.userId === st.session);
        const state = mine[0]?.status === 'in_progress' ? 'in_progress' : slot && mine.length < act.attempts ? 'open' : mine.length >= act.attempts && mine.length ? 'done'
          : Date.now() < act.main.start ? 'upcoming' : authz && act.makeup && Date.now() < act.makeup.start ? 'upcoming' : 'closed';
        const which = slot || (authz && Date.now() >= act.main.end ? 'makeup' : 'main'); const s = which === 'makeup' ? act.makeup : act.main;
        return out({ state, server_now: iso(Date.now()), results_published: act.status === 'results_published', activity: { id: act.id, title: act.title, max_duration_minutes: act.duration, max_attempts: act.attempts },
          slot: s ? { kind: which, starts_at: iso(s.start), ends_at: iso(s.end) } : null, attempts_used: mine.length, attempt_id: mine[0]?.id || null });
      },
      async start(activityId) {
        autoSubmit(); const act = st.activities.find((a) => a.id === activityId && a.status === 'published'); if (!act) fail('activity_unavailable');
        const run = st.attempts.find((a) => a.activityId === act.id && a.userId === st.session && a.status === 'in_progress'); if (run) return out(attemptState(run));
        const slot = slotFor(act, st.session); if (!slot) fail('not_open');
        const used = st.attempts.filter((a) => a.activityId === act.id && a.userId === st.session && a.status !== 'cancelled'); if (used.length >= act.attempts) fail('attempts_exhausted');
        const qs = drawQuestions(st.questions, { easy: act.easy, medium: act.medium, hard: act.hard });
        const a = { id: uid(), activityId: act.id, userId: st.session, no: used.length + 1, startedAt: Date.now(), endsAt: Date.now() + act.duration * 60e3, submittedAt: null, status: 'in_progress', score: null, duration: null, questions: qs.map((q) => ({ id: q.id, points: q.points })), answers: {} };
        st.attempts.push(a); return out(attemptState(a));
      },
      async attempt(activityId) { autoSubmit(); const a = st.attempts.filter((x) => x.activityId === activityId && x.userId === st.session && x.status !== 'cancelled').sort((x, y) => y.no - x.no)[0]; return out(a ? attemptState(a) : null); },
      async save(attemptId, qid, cid) {
        const a = st.attempts.find((x) => x.id === attemptId && x.userId === st.session); if (!a) fail('forbidden');
        if (a.status !== 'in_progress') return out({ ok: false, error: 'finished' });
        if (Date.now() > a.endsAt) { finish(a, 'auto_submitted'); return out({ ok: false, error: 'expired' }); }
        if (!a.questions.some((x) => x.id === qid) || !st.questions.find((q) => q.id === qid)?.choices.some((c) => c.id === cid)) fail('invalid_choice');
        a.answers[qid] = cid; return out({ ok: true, server_now: iso(Date.now()), ends_at: iso(a.endsAt) });
      },
      async submit(attemptId) { const a = st.attempts.find((x) => x.id === attemptId && x.userId === st.session); if (!a) fail('forbidden'); finish(a, Date.now() > a.endsAt ? 'auto_submitted' : 'submitted'); log('attempt.submit', a.id); return out(attemptState(a)); },
      event() {},
    },
    results: {
      async mine() {
        const act = activityOf(['results_published']); if (!act) return out({ published: false });
        const mine = st.attempts.filter((a) => a.activityId === act.id && a.userId === st.session); const avg = averageAttempts(mine); const t = teamOf(); const r = t && st.results.find((x) => x.activityId === act.id && x.teamId === t.id);
        return out({ published: true, activity: act.title, my_score: avg ? Math.round(avg.score * 100) / 100 : 0, my_max: avg ? act.easy + 2 * act.medium + 3 * act.hard : 0, took_test: !!avg, team_name: t?.name || null,
          team_score: r?.score ?? null, team_rank: r?.rank ?? null, team_count: st.results.filter((x) => x.activityId === act.id).length, decision: t ? st.decisions[t.id]?.decision || null : null });
      },
    },
    documents: {
      async mine() {
        const u = me(); const mineDocs = st.documents.filter((d) => d.userId === u.id);
        const items = [['school_proof', true], ['parental_authorization', !!u.profile.is_minor], ['id_or_cmu', false]].filter(([, req]) => req).concat([['id_or_cmu', false]]).filter((x, i, a) => a.findIndex((y) => y[0] === x[0]) === i)
          .map(([kind, required]) => { const d = mineDocs.find((x) => x.kind === kind); return { kind, required, status: d?.status || null, refusal_reason: d?.reason || null }; });
        return out({ eligible: isSelected(u.id), is_minor: !!u.profile.is_minor, items });
      },
      async upload(kind, file) {
        if (!isSelected(st.session)) fail('not_selected');
        const old = st.documents.find((d) => d.userId === st.session && d.kind === kind); if (old?.status === 'validated') fail('already_validated');
        st.documents = st.documents.filter((d) => d !== old); st.documents.push({ id: uid(), userId: st.session, kind, status: 'uploaded', reason: null, at: Date.now(), name: file.name });
        log('document.upload', kind); return out();
      },
    },
    notifications: {
      async list() { return out(st.notifications.filter((n) => n.userId === st.session).slice(0, 10)); },
      async markRead(id) { const n = st.notifications.find((x) => x.id === id); if (n) n.read_at = iso(Date.now()); return out(); },
    },
    announcements: { async list() { return out(st.announcements.filter((a) => a.published_at && a.audience !== 'delegates' || me()?.role === 'delegate').slice(0, 5)); } },
    delegate: {
      async dashboard() {
        need('delegate'); const inst = me().institutionId; const c = st.caravan; const ref = 'd-' + me().id.replace(/-/g, '').slice(0, 8);
        return out({ institution: st.institutions.find((i) => i.id === inst)?.name, registered: st.users.filter((u) => u.role === 'participant' && u.profile.institution_id === inst && complete(u.profile)).length,
          ref, via_qr: st.users.filter((x) => x.profile.referral === ref && complete(x.profile)).length, allocated: c.allocated, distributed: c.distributed, left: c.allocated - c.distributed, actions: [...c.actions].sort((a, b) => b.date.localeCompare(a.date)) });
      },
      async addAction({ date, place, reached }) { need('delegate'); if (!date || date > iso(Date.now() + D).slice(0, 10)) fail('invalid_date'); st.caravan.actions.push({ id: uid(), date, place, reached: Number(reached) }); return out({ ok: true }); },
      async declareFlyers(qty) { need('delegate'); if (!(qty > 0)) fail('invalid_quantity'); if (qty > st.caravan.allocated - st.caravan.distributed) fail('not_enough_flyers'); st.caravan.distributed += qty; return out({ ok: true }); },
    },
    admin: {
      async dashboard() {
        need('registration_manager', 'activity_manager', 'auditor', 'admin', 'super_admin'); const act = activityOf();
        return out({ registered: st.users.filter((u) => u.role === 'participant' && complete(u.profile) && u.charter).length, complete_teams: st.teams.filter((t) => t.members.length === TEAM_SIZE).length,
          docs_to_check: st.documents.filter((d) => d.status === 'uploaded' && d.kind !== 'id_or_cmu').length, makeups_to_handle: act ? candidates(act).filter((c) => !c.granted).length : 0,
          teams_to_validate: st.teams.filter((t) => t.members.length === TEAM_SIZE && !st.decisions[t.id]).map((t) => { const x = adminTeam(t); return { id: x.id, name: x.name, status: x.status, members: x.members, girls: x.girls, boys: x.boys }; }) });
      },
      async registrations({ search = '', institution = '', status = '', page = 0, size = 25 } = {}) {
        need('registration_manager', 'admin', 'super_admin'); const s = search.toLowerCase();
        let rows = st.users.filter((u) => u.role === 'participant').map(person).filter((p) => (!s || `${p.last_name} ${p.first_names} ${p.email}`.toLowerCase().includes(s)) && (!institution || p.institution === institution)
          && (!status || (status === 'registered' ? p.completed_at && p.charter_accepted : !p.completed_at || !p.charter_accepted)));
        return out({ rows: rows.slice(page * size, page * size + size), total: rows.length });
      },
      async institutions() { return out(st.institutions.map((i) => ({ id: i.id, name: i.name, short_name: i.short_name }))); },
      async teams() { need('registration_manager', 'auditor', 'admin', 'super_admin'); return out(st.teams.map(adminTeam)); },
      async teamMembers(teamId) { need('registration_manager', 'auditor', 'admin', 'super_admin'); return out(st.teams.find((t) => t.id === teamId).members.map((m) => person(U(m.userId)))); },
      async teamDocuments(teamId) { need('registration_manager', 'admin', 'super_admin'); const t = st.teams.find((x) => x.id === teamId); return out(st.documents.filter((d) => t.members.some((m) => m.userId === d.userId)).map((d) => ({ doc_id: d.id, user_id: d.userId, person: label(U(d.userId)), kind: d.kind, status: d.status, uploaded_at: iso(d.at) }))); },
      async exception(teamId, userId, action, reason) {
        need('admin', 'super_admin'); if ((reason || '').trim().length < 5) fail('reason_required'); const t = st.teams.find((x) => x.id === teamId); const u = U(userId);
        if (action === 'add') { if (teamOf(userId)) fail('already_in_team'); if (t.members.length >= TEAM_SIZE) fail('team_full'); t.members.push({ userId, gender: u.profile.gender, at: Date.now() }); } else drop(t, userId);
        log('team.exception.' + action, t.name, { reason }); return out({ ok: true });
      },
      async checks(teamId, c) { need('registration_manager', 'admin', 'super_admin'); st.checks[teamId] = { eligibility: !!c.eligibility, charter: !!c.charter, fraud: !!c.fraud, note: c.note || null }; log('team_checks.upsert', st.teams.find((t) => t.id === teamId).name, st.checks[teamId]); return out({ ok: true }); },
      // Retenues par le classement du test d'entrée seul (D-38) : vérifications faites, ordre du classement respecté.
      async selection(teamId, decision) {
        need('admin', 'super_admin'); const act = activityOf(); const res = st.results.find((r) => r.teamId === teamId && r.activityId === act.id); if (!res) fail('results_not_computed');
        const c = st.checks[teamId]; if (!c) fail('checks_required'); const ok = c.eligibility && c.charter && c.fraud; const sel = Object.entries(st.decisions).filter(([id, x]) => x.decision === 'selected' && id !== teamId).length;
        if (decision === 'selected') { if (!ok) fail('checks_required'); if (sel >= st.edition.selectionSize) fail('selection_full'); if (st.results.some((r) => r.activityId === act.id && r.rank < res.rank && !st.decisions[r.teamId])) fail('rank_order'); }
        else if (ok && sel < st.edition.selectionSize) fail('must_select');
        st.decisions[teamId] = { decision, activityId: act.id }; log('selection_decisions.upsert', st.teams.find((t) => t.id === teamId).name, { decision }); return out({ ok: true });
      },
      async edition() { need('admin', 'super_admin'); const e = st.edition; return out({ id: e.id, name: e.name, registration_opens_at: iso(e.opens), registration_closes_at: iso(e.closes), selection_size: e.selectionSize, document_retention_months: e.retention, ends_on: e.endsOn, team_size: 4, girls_per_team: 2, boys_per_team: 2 }); },
      async saveEdition(id, v) { need('admin', 'super_admin'); const e = st.edition; e.name = v.name; e.opens = v.registration_opens_at ? Date.parse(v.registration_opens_at) : null; e.closes = v.registration_closes_at ? Date.parse(v.registration_closes_at) : null; e.selectionSize = v.selection_size; e.retention = v.document_retention_months; e.endsOn = v.ends_on || null; log('editions.update', e.name); return out(); },
      async institutionsFull() { need('admin', 'super_admin'); return out([...st.institutions].sort((a, b) => a.name.localeCompare(b.name))); },
      async saveInstitution(r) { need('admin', 'super_admin'); const cur = r.id && st.institutions.find((x) => x.id === r.id); if (cur) Object.assign(cur, r); else st.institutions.push({ id: uid(), is_active: true, is_partner: false, is_distance: false, is_public: null, ...r }); return out(); },
      async localities() { need('admin', 'super_admin'); return out([...st.localities].sort((a, b) => a.name.localeCompare(b.name))); },
      async saveLocality(r) { need('admin', 'super_admin'); const cur = r.id && st.localities.find((x) => x.id === r.id); if (cur) Object.assign(cur, r); else st.localities.push({ id: uid(), is_eligible: true, ...r }); return out(); },
      async documents() { need('registration_manager', 'admin', 'super_admin'); return out(st.documents.filter((d) => d.status === 'uploaded' && d.kind !== 'id_or_cmu').map((d) => ({ id: d.id, kind: d.kind, status: d.status, uploaded_at: iso(d.at), person: label(U(d.userId)), team_name: teamOf(d.userId)?.name || null }))); },
      async openDocument(id) { need('registration_manager', 'admin', 'super_admin'); const d = st.documents.find((x) => x.id === id); log('document.open', d.kind); return out('data:text/html;charset=utf-8,' + encodeURIComponent('<meta charset="utf-8"><title>Document de démonstration</title><body style="font-family:sans-serif;padding:2rem"><h1>Document de démonstration</h1><p>En production, ce lien temporaire (quelques minutes) ouvre le fichier déposé. Chaque ouverture est inscrite dans le journal d’audit.</p>')); },
      async reviewDocument(id, status, reason) { need('registration_manager', 'admin', 'super_admin'); if (status === 'refused' && (reason || '').trim().length < 3) fail('reason_required'); const d = st.documents.find((x) => x.id === id); d.status = status; d.reason = status === 'refused' ? reason : null; notify(d.userId, 'document.' + status, status === 'validated' ? 'Un de vos documents a été validé.' : `Un de vos documents a été refusé : ${reason}.`); log('document.' + status, d.kind); return out({ ok: true }); },
      async dueDocuments() { return out([]); }, async purgeDocuments() { need('admin', 'super_admin'); return out(0); },
      async makeups(activityId) { need('registration_manager', 'admin', 'super_admin'); return out(candidates(st.activities.find((a) => a.id === activityId))); },
      async grantMakeup(activityId, userId, reason) { need('registration_manager', 'admin', 'super_admin'); if ((reason || '').trim().length < 5) fail('reason_required'); const a = st.activities.find((x) => x.id === activityId); if (!a.makeup) fail('no_makeup_slot'); if (!st.makeups.some((m) => m.activityId === activityId && m.userId === userId)) st.makeups.push({ activityId, userId, reason }); notify(userId, 'makeup.granted', 'Un rattrapage du test d’entrée vous a été accordé.'); log('makeup_authorizations.insert', label(U(userId)), { reason }); return out({ ok: true }); },
      async questions({ status = '', level = '', category = '', q = '' } = {}) { need('activity_manager', 'admin', 'super_admin'); return out(st.questions.filter((x) => (!status || x.status === status) && (!level || x.level === Number(level)) && (!category || x.category === category) && (!q || x.statement.toLowerCase().includes(q.toLowerCase())))
        .map((x) => ({ id: x.id, statement: x.statement, category: x.category, level: x.level, points: x.points, status: x.status, author_label: x.author, reviewer_label: x.reviewer }))); },
      async question(id) { need('activity_manager', 'admin', 'super_admin'); const q = st.questions.find((x) => x.id === id); return out({ id: q.id, statement: q.statement, category: q.category, level: q.level, points: q.points, status: q.status, author: q.author, reviewer: q.reviewer, review_note: q.note, choices: q.choices.map((c) => c.label), correct: ['activity_manager', 'super_admin'].includes(me().role) ? q.correct : null }); },
      async saveQuestion(p) {
        need('activity_manager', 'super_admin'); const n = p.choices.length; if (n < 2 || n > 6 || !(p.correct >= 0 && p.correct < n) || p.choices.some((c) => !String(c).trim())) fail('invalid_choices');
        let q = p.id && st.questions.find((x) => x.id === p.id);
        if (q && st.attempts.some((a) => a.questions.some((x) => x.id === q.id))) fail('question_in_use');
        if (!q) { q = { id: uid(), author: label(me()), reviewer: null, note: null }; st.questions.push(q); }
        Object.assign(q, { statement: p.statement.trim(), category: p.category, level: Number(p.level), points: Number(p.level), status: p.submit ? 'to_review' : 'draft', reviewer: null, note: null, choices: p.choices.map((label) => ({ id: uid(), label: label.trim() })), correct: p.correct });
        return out(q.id);
      },
      async reviewQuestion(id, approve, note) {
        need('activity_manager', 'super_admin'); const q = st.questions.find((x) => x.id === id); if (q.status !== 'to_review') fail('invalid_state'); if (q.author.toLowerCase() === label(me()).toLowerCase()) fail('same_reviewer');
        if (approve) { q.status = 'approved'; q.reviewer = label(me()); q.note = null; } else { q.status = 'draft'; q.note = note || null; q.reviewer = null; } log('question.review', q.statement.slice(0, 40), { approved: approve }); return out({ ok: true });
      },
      async importQuestions(items) {
        need('activity_manager', 'super_admin'); if (!Array.isArray(items) || !items.length) throw new Error('mt:import_invalid:0:empty');
        const cats = { logique: 'logic', logic: 'logic', 'culture numérique': 'digital', digital: 'digital', 'culture générale': 'general', general: 'general' }; const add = [];
        items.forEach((e, i) => {
          const n = i + 1; if (!String(e.author || '').trim() || !String(e.reviewer || '').trim()) throw new Error(`mt:import_invalid:${n}:author_or_reviewer_missing`);
          if (e.author.trim().toLowerCase() === e.reviewer.trim().toLowerCase()) throw new Error(`mt:import_invalid:${n}:same_author_reviewer`);
          const cat = cats[String(e.category).toLowerCase().trim()]; if (!cat || ![1, 2, 3].includes(Number(e.level)) || !Array.isArray(e.choices) || e.choices.length < 2 || e.choices.length > 6 || !(e.correct >= 0 && e.correct < e.choices.length)) throw new Error(`mt:import_invalid:${n}:format`);
          add.push({ id: uid(), statement: String(e.statement).trim(), category: cat, level: Number(e.level), points: Number(e.level), status: 'approved', author: e.author.trim(), reviewer: e.reviewer.trim(), note: null, choices: e.choices.map((label) => ({ id: uid(), label: String(label).trim() })), correct: e.correct });
        });
        st.questions.push(...add); log('questions.import', '', { count: add.length }); return out(add.length);
      },
      async activities() { need('activity_manager', 'registration_manager', 'auditor', 'admin', 'super_admin'); return out([...st.activities].sort((a, b) => b.createdAt - a.createdAt).map(actView)); },
      async saveActivity(p) {
        need('activity_manager', 'admin', 'super_admin'); let a = p.id && st.activities.find((x) => x.id === p.id); if (a && lockedAct(a)) fail('settings_locked'); if (!(Number(p.max_duration_minutes) >= 1 && Number(p.max_duration_minutes) <= 120)) fail('invalid_duration');
        if (!a) { a = { id: uid(), status: 'draft', createdAt: Date.now(), resultsAt: null }; st.activities.push(a); }
        const ms = (v) => (v ? Date.parse(v) : null);
        Object.assign(a, { title: p.title.trim(), opens: ms(p.opens_at), closes: ms(p.closes_at), duration: Number(p.max_duration_minutes) || 60, attempts: Number(p.max_attempts) || 1, easy: Number(p.easy_count) || 0, medium: Number(p.medium_count) || 0, hard: Number(p.hard_count) || 0 });
        if (p.main_start) a.main = { start: ms(p.main_start), end: ms(p.main_end) }; if (p.makeup_start) a.makeup = { start: ms(p.makeup_start), end: ms(p.makeup_end) };
        return out(a.id);
      },
      async publishActivity(id) {
        need('activity_manager', 'admin', 'super_admin'); const a = st.activities.find((x) => x.id === id); if (a.status !== 'draft') fail('invalid_state'); if (!a.opens || !a.closes || !a.main || a.easy + a.medium + a.hard === 0) fail('activity_incomplete');
        const n = (l) => st.questions.filter((q) => q.status === 'approved' && q.level === l).length; if ((a.easy && n(1) < 3 * a.easy) || (a.medium && n(2) < 3 * a.medium) || (a.hard && n(3) < 3 * a.hard)) fail('bank_too_small');
        a.status = 'published'; log('activities.update', a.title, { status: 'published' }); return out({ ok: true });
      },
      async results(activityId) {
        need('registration_manager', 'activity_manager', 'auditor', 'admin', 'super_admin');
        return out(st.results.filter((r) => r.activityId === activityId).sort((a, b) => a.rank - b.rank).map((r) => { const t = st.teams.find((x) => x.id === r.teamId); return { team_id: r.teamId, team: t?.name || '', members: t?.members.length, decision: st.decisions[r.teamId]?.decision || null, score: r.score, duration: r.duration, rank: r.rank }; }));
      },
      async computeResults(activityId) { need('admin', 'super_admin'); const a = st.activities.find((x) => x.id === activityId); if (a.status === 'results_published') fail('activity_closed'); autoSubmit(); const n = compute(a); log('results.compute', a.title, { teams: n }); return out(n); },
      async publishResults(activityId) {
        need('admin', 'super_admin'); const a = st.activities.find((x) => x.id === activityId); if (a.status !== 'published') fail('invalid_state'); autoSubmit();
        if (st.attempts.some((x) => x.activityId === a.id && x.status === 'in_progress')) fail('attempts_in_progress'); compute(a); a.status = 'results_published'; a.resultsAt = Date.now(); log('results.publish', a.title); return out({ ok: true });
      },
      async announcements() { need('content_manager', 'registration_manager', 'auditor', 'admin', 'super_admin'); return out(st.announcements); },
      async saveAnnouncement(a) { need('content_manager', 'admin', 'super_admin'); const row = { title: a.title, body: a.body, audience: a.audience, published_at: a.publish ? iso(Date.now()) : null }; const cur = a.id && st.announcements.find((x) => x.id === a.id); if (cur) Object.assign(cur, row); else st.announcements.unshift({ id: uid(), created_at: iso(Date.now()), ...row }); return out(); },
      async deleteAnnouncement(id) { need('content_manager', 'admin', 'super_admin'); st.announcements = st.announcements.filter((x) => x.id !== id); return out(); },
      async audit({ search = '', page = 0, size = 30 } = {}) { need('admin', 'super_admin', 'auditor'); const rows = st.audit.filter((x) => !search || x.action.includes(search)); return out({ rows: rows.slice(page * size, page * size + size), total: rows.length }); },
      async findUser(email) { const u = st.users.find((x) => x.email === String(email).toLowerCase()); return out(u ? { id: u.id, email: u.email, last_name: u.profile.last_name, first_names: u.profile.first_names } : null); },
      async setRole(userId, role, institutionId) { need('super_admin'); if (role === 'delegate' && !institutionId) fail('institution_required'); const u = U(userId); if (userId === st.session && role !== 'super_admin' && st.users.filter((x) => x.role === 'super_admin').length <= 1) fail('last_super_admin'); u.role = role; u.institutionId = role === 'delegate' ? institutionId : null; log('user_roles.update', u.email, { role }); return out({ ok: true }); },
      async staff() { need('super_admin'); return out(st.users.filter((u) => u.role !== 'participant').map((u) => ({ user_id: u.id, role: u.role, institution_id: u.institutionId, email: u.email }))); },
      async allocateFlyers(institutionId, qty) { need('admin', 'super_admin'); st.caravan.allocated += qty; return out({ ok: true }); },
    },
  };
}
