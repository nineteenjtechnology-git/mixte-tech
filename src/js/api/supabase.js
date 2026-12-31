// Implémentation Supabase de l'interface de données.
// Aucune règle métier ici : tout est contrôlé par la base (RLS et fonctions, voir supabase/migrations).
import { createClient } from '@supabase/supabase-js';

const clean = (s) => String(s || '').replace(/[,()%*\\]/g, ' ').trim();   // recherche : pas de syntaxe de filtre

export function createApi(cfg) {
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error('Configuration Supabase manquante : renseignez site/config.js');
  const sb = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  const ok = ({ data, error, count }) => { if (error) throw error; return count != null ? { data, count } : data; };
  const rpc = (fn, args) => sb.rpc(fn, args).then(ok);
  const origin = location.origin;
  let cached = null;

  const auth = {
    async session() {
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return (cached = null);
      if (cached?.user.id === session.user.id) return cached;
      const r = ok(await sb.from('user_roles').select('role, institution_id').eq('user_id', session.user.id).maybeSingle());
      return (cached = { user: { id: session.user.id, email: session.user.email }, role: r?.role || 'participant', institutionId: r?.institution_id || null });
    },
    async signUp({ email, password, captcha }) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/app/`, captchaToken: captcha || undefined } });
      if (error) throw error;
      return { needsVerification: !data.session };
    },
    async signIn({ email, password, captcha }) { ok(await sb.auth.signInWithPassword({ email, password, options: { captchaToken: captcha || undefined } })); cached = null; },
    async signInGoogle() { ok(await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${origin}/app/` } })); },
    async signOut() { cached = null; await sb.auth.signOut(); },
    async resend(email) { ok(await sb.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${origin}/app/` } })); },
    async reset(email, captcha) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/app/`, captchaToken: captcha || undefined })); },
    async updatePassword(password) { ok(await sb.auth.updateUser({ password })); },
    // Double authentification (TOTP) : obligatoire pour les rôles administratifs, contrôlée aussi par la base (niveau aal2).
    async mfaState() {
      const { data: lvl, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel(); if (error) throw error;
      const { data: f } = await sb.auth.mfa.listFactors();
      return { ok: lvl.currentLevel === 'aal2', current: lvl.currentLevel, next: lvl.nextLevel, verifiedFactorId: (f?.totp || [])[0]?.id || null };
    },
    async mfaEnroll() {
      const { data: f } = await sb.auth.mfa.listFactors();
      for (const x of (f?.all || []).filter((y) => y.status === 'unverified')) await sb.auth.mfa.unenroll({ factorId: x.id });
      const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Mixte-Tech ${Date.now()}` }); if (error) throw error;
      return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
    },
    async mfaVerify(factorId, code) {
      const { data: ch, error } = await sb.auth.mfa.challenge({ factorId }); if (error) throw error;
      const v = await sb.auth.mfa.verify({ factorId, challengeId: ch.id, code }); if (v.error) throw v.error; cached = null;
    },
    async refresh() { cached = null; await sb.auth.refreshSession().catch(() => {}); return auth.session(); },
    onChange(cb) { sb.auth.onAuthStateChange((event) => setTimeout(() => cb(event), 0)); },
  };
  const uid = async () => (await auth.session()).user.id;

  const charter = async () => {
    const c = ok(await sb.from('charter_versions').select('id, version, title, summary').eq('is_current', true).single());
    return { id: c.id, version: c.version, title: c.title, intro: c.summary.intro, principles: c.summary.principles };
  };

  return {
    auth,
    async lookups() {
      const [i, l, k] = await Promise.all([
        sb.from('institutions').select('id, name').eq('is_active', true).order('name').then(ok),
        sb.from('localities').select('id, name').eq('is_eligible', true).order('name').then(ok),
        sb.from('lookups').select('kind, code, label, position').order('position').then(ok)]);
      return { institutions: i, localities: l, levels: k.filter((x) => x.kind === 'level'), sources: k.filter((x) => x.kind === 'source') };
    },
    charter,
    profile: {
      async get() {
        const id = await uid(); const c = await charter();
        const p = ok(await sb.from('profiles').select('*').eq('id', id).single());
        const a = ok(await sb.from('charter_acceptances').select('id').eq('user_id', id).eq('charter_version_id', c.id).limit(1));
        return { ...p, completed: !!p.completed_at, charter_accepted: a.length > 0 };
      },
      async save(values) { const id = await uid(); ok(await sb.from('profiles').update(values).eq('id', id)); },
      acceptCharter: (imageRights) => rpc('accept_charter', { p_image_rights: !!imageRights }),
    },
    team: {
      mine: () => rpc('my_team'),
      create: (name) => rpc('create_team', { p_name: name }),
      join: (code) => rpc('join_team', { p_code: code }),
      remove: (userId) => rpc('remove_member', { p_user: userId }),
      leave: () => rpc('leave_team'),
      dissolve: () => rpc('dissolve_team'),
      regenerateCode: () => rpc('regenerate_team_code'),
      setCodeActive: (active) => rpc('set_team_code_active', { p_active: active }),
    },
    test: {
      status: () => rpc('test_status'),
      start: (activityId) => rpc('start_attempt', { p_activity: activityId }),
      attempt: (activityId) => rpc('get_attempt', { p_activity: activityId }),
      save: (attemptId, questionId, choiceId) => rpc('save_answer', { p_attempt: attemptId, p_question: questionId, p_choice: choiceId }),
      submit: (attemptId) => rpc('submit_attempt', { p_attempt: attemptId }),
      event: (attemptId, kind) => { sb.rpc('log_attempt_event', { p_attempt: attemptId, p_kind: kind }).then(() => {}, () => {}); },
    },
    results: { mine: () => rpc('my_results') },
    documents: {
      mine: () => rpc('my_documents'),
      async upload(kind, file) {
        const id = await uid(); const ext = { 'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png' }[file.type];
        if (!ext) throw new Error('mt:invalid_path');
        const path = `${id}/${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from('documents').upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        try {
          const r = await rpc('register_document', { p_kind: kind, p_path: path });
          if (r?.replaced_path) sb.storage.from('documents').remove([r.replaced_path]).catch(() => {});
        } catch (e) { sb.storage.from('documents').remove([path]).catch(() => {}); throw e; }
      },
    },
    notifications: {
      list: async () => ok(await sb.from('notifications').select('id, kind, body, read_at, created_at').order('created_at', { ascending: false }).limit(10)),
      markRead: async (id) => { ok(await sb.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id)); },
    },
    announcements: { list: async () => ok(await sb.from('announcements').select('id, title, body, audience, published_at').order('published_at', { ascending: false }).limit(5)) },
    delegate: {
      dashboard: () => rpc('delegate_dashboard'),
      addAction: ({ date, place, reached }) => rpc('add_caravan_action', { p_date: date, p_place: place, p_reached: reached }),
      declareFlyers: (qty) => rpc('declare_flyers', { p_qty: qty }),
    },
    admin: {
      dashboard: () => rpc('admin_dashboard'),
      async registrations({ search = '', institution = '', status = '', page = 0, size = 25 } = {}) {
        let q = sb.from('admin_registrations').select('*', { count: 'exact' }).order('created_at', { ascending: false });
        const s = clean(search);
        if (s) q = q.or(`last_name.ilike.%${s}%,first_names.ilike.%${s}%,email.ilike.%${s}%`);
        if (institution) q = q.eq('institution', institution);
        if (status === 'registered') q = q.not('completed_at', 'is', null).eq('charter_accepted', true);
        if (status === 'incomplete') q = q.or('completed_at.is.null,charter_accepted.eq.false');
        const r = ok(await q.range(page * size, page * size + size - 1));
        return { rows: r.data, total: r.count };
      },
      institutions: async () => ok(await sb.from('institutions').select('id, name').order('name')),
      teams: async () => ok(await sb.from('admin_teams').select('*').order('created_at')),
      teamMembers: async (teamId) => ok(await sb.from('admin_registrations').select('*').eq('team_id', teamId)),
      teamDocuments: (teamId) => rpc('team_documents', { p_team: teamId }),
      exception: (teamId, userId, action, reason) => rpc('team_exception', { p_team: teamId, p_user: userId, p_action: action, p_reason: reason }),
      checks: (teamId, c) => rpc('record_checks', { p_team: teamId, p_eligibility: c.eligibility, p_charter: c.charter, p_fraud: c.fraud, p_note: c.note || null }),
      selection: (teamId, decision) => rpc('record_selection', { p_team: teamId, p_decision: decision }),
      edition: async () => ok(await sb.from('editions').select('*').eq('is_current', true).single()),
      saveEdition: async (id, v) => { ok(await sb.from('editions').update(v).eq('id', id)); },
      institutionsFull: async () => ok(await sb.from('institutions').select('*').order('name')),
      saveInstitution: async (r) => { ok(r.id ? await sb.from('institutions').update(r).eq('id', r.id) : await sb.from('institutions').insert(r)); },
      localities: async () => ok(await sb.from('localities').select('*').order('name')),
      saveLocality: async (r) => { ok(r.id ? await sb.from('localities').update(r).eq('id', r.id) : await sb.from('localities').insert(r)); },
      documents: async () => ok(await sb.from('admin_documents').select('*').eq('status', 'uploaded').order('uploaded_at')),
      async openDocument(docId) {
        const r = await rpc('open_document', { p_doc: docId });
        const s = ok(await sb.storage.from('documents').createSignedUrl(r.path, 120));
        return s.signedUrl;
      },
      reviewDocument: (docId, status, reason) => rpc('review_document', { p_doc: docId, p_status: status, p_reason: reason || null }),
      dueDocuments: () => rpc('due_documents'),
      async purgeDocuments() {
        const due = await rpc('due_documents'); if (!due.length) return 0;
        const rm = await sb.storage.from('documents').remove(due.map((d) => d.path)); if (rm.error) throw rm.error;
        return rpc('confirm_document_purge', { p_ids: due.map((d) => d.id) });
      },
      makeups: (activityId) => rpc('makeup_candidates', { p_activity: activityId }),
      grantMakeup: (activityId, userId, reason) => rpc('grant_makeup', { p_activity: activityId, p_user: userId, p_reason: reason }),
      async questions({ status = '', level = '', category = '', q = '' } = {}) {
        let x = sb.from('questions').select('id, statement, category, level, points, status, author_label, reviewer_label').order('created_at', { ascending: false }).limit(300);
        if (status) x = x.eq('status', status); if (level) x = x.eq('level', Number(level)); if (category) x = x.eq('category', category);
        if (clean(q)) x = x.ilike('statement', `%${clean(q)}%`);
        return ok(await x);
      },
      question: (id) => rpc('get_question', { p_id: id }),
      saveQuestion: (p) => rpc('save_question', { p }),
      reviewQuestion: (id, approve, note) => rpc('review_question', { p_id: id, p_approve: approve, p_note: note || null }),
      importQuestions: (items) => rpc('import_questions', { p_items: items }),
      activities: () => rpc('list_activities'),
      saveActivity: (p) => rpc('save_activity', { p }),
      publishActivity: (id) => rpc('publish_activity', { p_id: id }),
      async results(activityId) {
        const [r, teams] = await Promise.all([
          sb.from('team_results').select('team_id, score, total_duration_seconds, rank').eq('activity_id', activityId).order('rank').then(ok),
          sb.from('admin_teams').select('id, name, members, decision').then(ok).catch(() => [])]);
        const byId = Object.fromEntries(teams.map((t) => [t.id, t]));
        return r.map((x) => ({ team_id: x.team_id, team: byId[x.team_id]?.name || '', members: byId[x.team_id]?.members, decision: byId[x.team_id]?.decision || null, score: Number(x.score), duration: x.total_duration_seconds, rank: x.rank }));
      },
      computeResults: (activityId) => rpc('compute_results', { p_activity: activityId }),
      publishResults: (activityId) => rpc('publish_results', { p_activity: activityId }),
      announcements: async () => ok(await sb.from('announcements').select('*').order('created_at', { ascending: false })),
      async saveAnnouncement(a) {
        const row = { title: a.title, body: a.body, audience: a.audience, published_at: a.publish ? (a.published_at || new Date().toISOString()) : null };
        ok(a.id ? await sb.from('announcements').update(row).eq('id', a.id) : await sb.from('announcements').insert(row));
      },
      deleteAnnouncement: async (id) => { ok(await sb.from('announcements').delete().eq('id', id)); },
      async audit({ search = '', page = 0, size = 30 } = {}) {
        let q = sb.from('audit_log').select('id, at, actor_label, actor_role, action, entity, meta', { count: 'exact' }).order('at', { ascending: false });
        if (clean(search)) q = q.ilike('action', `%${clean(search)}%`);
        const r = ok(await q.range(page * size, page * size + size - 1));
        return { rows: r.data, total: r.count };
      },
      async findUser(email) { return ok(await sb.from('profiles').select('id, email, last_name, first_names').eq('email', clean(email).toLowerCase()).maybeSingle()); },
      setRole: (userId, role, institutionId) => rpc('set_user_role', { p_user: userId, p_role: role, p_institution: institutionId || null }),
      async staff() {
        const r = ok(await sb.from('user_roles').select('user_id, role, institution_id').neq('role', 'participant'));
        const p = r.length ? ok(await sb.from('profiles').select('id, email').in('id', r.map((x) => x.user_id))) : [];
        const by = Object.fromEntries(p.map((x) => [x.id, x.email])); return r.map((x) => ({ ...x, email: by[x.user_id] }));
      },
      allocateFlyers: (institutionId, qty) => rpc('allocate_flyers', { p_institution: institutionId, p_qty: qty }),
    },
  };
}
