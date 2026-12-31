// Tests de sécurité et de règles métier, rejoués sur un vrai PostgreSQL (PGlite).
// Ils reprennent la section 14 du Plan de sécurité et les scénarios du Plan de tests.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (p) => readFileSync(new URL(p, root), 'utf8');
const db = new PGlite();
const q = async (sql, params = []) => (await db.query(sql, params)).rows;
const id = (prefix, n) => `00000000-0000-0000-${prefix}-${String(n).padStart(12, '0')}`;
const U = {
  superadm: id('a000', 1), admin: id('a000', 2), regmgr: id('a000', 3), actmgr: id('a000', 4), actmgr2: id('a000', 5),
  content: id('a000', 6), auditor: id('a000', 7), delegate: id('a000', 8),
  g1: id('b000', 1), g2: id('b000', 2), g3: id('b000', 3), g4: id('b000', 4), g5: id('b000', 5),
  m1: id('c000', 1), m2: id('c000', 2), m3: id('c000', 3), m4: id('c000', 4), m5: id('c000', 5),
};
// Exécute fn avec l'identité d'une personne (null = visiteur non connecté).
async function as(uid, fn) {
  await db.exec(`select set_config('request.jwt.claim.sub', '${uid || ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
  try { return await fn(); } finally { await db.exec('reset role;'); }
}
const rpc = (name, ...args) =>
  q(`select public.${name}(${args.map((_, i) => '$' + (i + 1)).join(', ')}) as r`, args).then((r) => r[0].r);
const rpcJson = (name, obj) => q(`select public.${name}($1::jsonb) as r`, [JSON.stringify(obj)]).then((r) => r[0].r);
const mt = (code) => new RegExp('mt:' + code);
let keys = {}; let act; let teamA; let teamB; let codeA; let codeB;

before(async () => {
  await db.exec(read('tests/db/shim.sql'));
  for (const f of readdirSync(new URL('supabase/migrations/', root)).sort()) await db.exec(read('supabase/migrations/' + f));
  await db.exec(`select set_config('app.mfa_optional', 'on', false);`);   // la double authentification est testée à part
  await db.exec(read('supabase/seed.sql'));
  await db.exec(read('supabase/seed_demo.sql'));
  const inst = (await q(`select id from institutions order by name limit 1`))[0].id;
  for (const [k, uid] of Object.entries(U)) await q(`insert into auth.users (id, email) values ($1, $2)`, [uid, `${k}@test.mixte-tech.local`]);
  const roles = { superadm: 'super_admin', admin: 'admin', regmgr: 'registration_manager', actmgr: 'activity_manager',
    actmgr2: 'activity_manager', content: 'content_manager', auditor: 'auditor', delegate: 'delegate' };
  for (const [k, r] of Object.entries(roles)) await q(`update user_roles set role = $2, institution_id = $3 where user_id = $1`, [U[k], r, k === 'delegate' ? inst : null]);
  const people = Object.keys(U).filter((k) => /^[gm]\d$/.test(k));
  for (const k of people) {
    await q(`update profiles set last_name = $2, first_names = $3, phone = '+22507000000', gender = $4, institution_id = $5,
             field_of_study = 'Informatique', level = 'L2', locality_id = (select id from localities where name = 'Cocody') where id = $1`,
      [U[k], 'Nom' + k.toUpperCase(), 'Prenom' + k, k[0] === 'g' ? 'F' : 'M', inst]);
    await q(`insert into charter_acceptances (user_id, charter_version_id) select $1, id from charter_versions where is_current`, [U[k]]);
  }
  for (const k of ['actmgr', 'actmgr2', 'admin', 'regmgr']) await q(`update profiles set last_name = $2, first_names = 'Staff', phone = '+22507000001' where id = $1`, [U[k], 'Staff' + k]);
  await q(`update editions set registration_opens_at = now() - interval '1 day', registration_closes_at = now() + interval '30 days', selection_size = 1 where is_current`);
  keys = Object.fromEntries((await q(`select question_id, choice_id from question_keys`)).map((r) => [r.question_id, r.choice_id]));
});

test('structure : RLS partout, aucune fonction ouverte aux visiteurs sauf le calendrier, search_path fixé', async () => {
  assert.deepEqual(await q(`select tablename from pg_tables where schemaname = 'public' and not rowsecurity`), []);
  const anonFns = await q(`select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and has_function_privilege('anon', p.oid, 'execute')`);
  assert.deepEqual(anonFns.map((r) => r.proname), ['public_calendar']);
  const noPath = await q(`select p.proname from pg_proc p where p.pronamespace in ('public'::regnamespace, 'app'::regnamespace) and p.prosecdef
    and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
  assert.deepEqual(noPath, []);
  const anonTables = await q(`select table_name from information_schema.role_table_grants where grantee = 'anon' and table_schema = 'public' and privilege_type = 'SELECT'`);
  assert.deepEqual(anonTables.map((r) => r.table_name), ['announcements']);
});

test('visiteur : ne lit que les données publiques', async () => {
  await q(`insert into announcements (title, body, audience, published_at) values ('Publique', 'texte public', 'public', now()), ('Interne', 'texte interne', 'participants', now())`);
  await as(null, async () => {
    assert.equal((await q(`select count(*)::int as n from announcements`))[0].n, 1);
    await assert.rejects(q(`select * from profiles`), /permission denied/);
    await assert.rejects(q(`select * from teams`), /permission denied/);
    assert.ok((await rpc('public_calendar')).edition);
    await assert.rejects(rpc('my_team'), /permission denied/);
  });
});

test('une personne ne lit aucune ligne d’une autre (profil), le personnel habilité si', async () => {
  await as(U.g1, async () => {
    const rows = await q(`select id from profiles`);
    assert.deepEqual(rows.map((r) => r.id), [U.g1]);
  });
  await as(U.regmgr, async () => assert.ok((await q(`select count(*)::int as n from profiles`))[0].n >= 10));
  await as(U.actmgr, async () => assert.deepEqual((await q(`select id from profiles`)).map((r) => r.id), [U.actmgr], 'seulement son propre profil'));
});

test('rôles : impossible de se donner un rôle, changements réservés au super administrateur et tracés', async () => {
  await as(U.g1, async () => {
    await assert.rejects(q(`update user_roles set role = 'super_admin' where user_id = $1`, [U.g1]), /permission denied/);
    await assert.rejects(rpc('set_user_role', U.g1, 'super_admin'), mt('forbidden'));
  });
  await as(U.admin, async () => await assert.rejects(rpc('set_user_role', U.g1, 'admin'), mt('forbidden')));
  await as(U.superadm, async () => {
    await assert.rejects(rpc('set_user_role', U.superadm, 'admin'), mt('last_super_admin'));
    await rpc('set_user_role', U.g3, 'content_manager');
    await rpc('set_user_role', U.g3, 'participant');
  });
  assert.ok((await q(`select 1 from audit_log where action = 'user_roles.update'`)).length >= 2);
});

test('clés de réponse : aucun accès pour les participants ni pour l’administrateur', async () => {
  const anyQ = (await q(`select id from questions limit 1`))[0].id;
  await as(U.g1, async () => {
    assert.equal((await q(`select count(*)::int as n from question_keys`))[0].n, 0);
    assert.equal((await q(`select count(*)::int as n from questions`))[0].n, 0);
    await assert.rejects(rpc('get_question', anyQ), mt('forbidden'));
  });
  await as(U.admin, async () => {
    assert.equal((await q(`select count(*)::int as n from question_keys`))[0].n, 0);
    assert.equal((await q(`select count(*)::int as n from questions`))[0].n, 30);
    assert.equal((await rpc('get_question', anyQ)).correct, null);
  });
  await as(U.actmgr, async () => {
    assert.equal((await q(`select count(*)::int as n from question_keys`))[0].n, 30);
    assert.equal(typeof (await rpc('get_question', anyQ)).correct, 'number');
  });
});

test('équipes : 2 filles + 2 garçons, code, essais limités, code lisible du capitaine seulement', async () => {
  await as(U.g1, async () => {
    const t = await rpc('create_team', '  Les   Lionnes ');
    assert.equal(t.name, 'Les Lionnes'); assert.equal(t.is_captain, true); assert.equal(t.status, 'draft');
    assert.match(t.code, /^[A-HJKMNP-TV-Z2-9]{4}-[A-HJKMNP-TV-Z2-9]{4}$/);
    codeA = t.code; teamA = t.id;
    await assert.rejects(rpc('create_team', 'Autre équipe'), mt('already_in_team'));
  });
  await as(U.g2, async () => {
    await assert.rejects(rpc('create_team', 'les lionnes'), mt('name_taken'));
    const r = await rpc('join_team', codeA.toLowerCase().replace('-', ' '));
    assert.equal(r.ok, true); assert.equal(r.team.members.length, 2); assert.equal(r.team.code, null);
    assert.ok(!JSON.stringify(r).includes('+2250700'), 'aucun téléphone dans la vue équipe');
    assert.equal((await q(`select count(*)::int as n from team_codes`))[0].n, 0);
  });
  await as(U.g3, async () => {
    const r = await rpc('join_team', codeA);
    assert.deepEqual([r.ok, r.error], [false, 'no_slot_for_gender']);
  });
  await as(U.m1, async () => assert.equal((await rpc('join_team', codeA)).ok, true));
  await as(U.m2, async () => {
    const r = await rpc('join_team', codeA);
    assert.equal(r.ok, true); assert.equal(r.team.status, 'complete'); assert.equal(r.team.team_size, 4); assert.deepEqual(r.team.free, { F: 0, M: 0 });
  });
  await as(U.m3, async () => {
    assert.equal((await rpc('join_team', codeA)).error, 'team_full');
    for (let i = 0; i < 5; i++) assert.equal((await rpc('join_team', 'ZZZZ-ZZZZ')).error, 'invalid_code');
    assert.equal((await rpc('join_team', codeA)).error, 'too_many_attempts');
  });
  await as(U.g1, async () => {
    assert.equal((await q(`select count(*)::int as n from team_codes`))[0].n, 1);
    assert.equal((await q(`select count(*)::int as n from team_members`))[0].n, 4);
    assert.equal((await q(`select count(*)::int as n from teams`))[0].n, 1);
  });
});

test('équipes : retrait par le capitaine avant verrouillage, refus après, dérogation tracée', async () => {
  await as(U.g4, async () => { const t = await rpc('create_team', 'Les Cosmos'); teamB = t.id; codeB = t.code; });
  await as(U.g5, async () => assert.equal((await rpc('join_team', codeB)).ok, true));
  await as(U.g4, async () => {
    const t = await rpc('remove_member', U.g5);
    assert.equal(t.members.length, 1); assert.deepEqual(t.free, { F: 1, M: 2 });
    await assert.rejects(rpc('remove_member', U.g4), mt('cannot_remove_captain'));
  });
  await as(U.g5, async () => {
    assert.equal((await q(`select count(*)::int as n from notifications`))[0].n, 1);
    assert.equal((await rpc('join_team', codeB)).ok, true);
  });
  await as(U.m4, async () => assert.equal((await rpc('join_team', codeB)).ok, true));
  await q(`update editions set registration_closes_at = now() - interval '1 minute' where is_current`);
  await as(U.g4, async () => await assert.rejects(rpc('remove_member', U.g5), mt('team_locked')));
  await as(U.m5, async () => await assert.rejects(rpc('create_team', 'Tard'), mt('registration_closed')));
  await as(U.admin, async () => {
    await assert.rejects(rpc('team_exception', teamB, U.m5, 'add', ''), mt('reason_required'));
    await rpc('team_exception', teamB, U.m5, 'add', 'Dérogation de test après verrouillage');
  });
  assert.equal((await q(`select app.team_state($1) as s`, [teamB]))[0].s, 'submitted', 'au complet et verrouillée : Soumise');
  assert.ok((await q(`select 1 from audit_log where action = 'team.exception.add'`)).length === 1);
  await q(`update editions set registration_closes_at = now() + interval '30 days' where is_current`);
});

test('banque : relecteur différent de l’auteur, import refusé si auteur = relecteur, clés dans la table des clés', async () => {
  let id1;
  await as(U.actmgr, async () => {
    id1 = await rpcJson('save_question', { statement: 'Question de test ?', category: 'logic', level: 2, choices: ['A', 'B', 'C', 'D'], correct: 1, submit: true });
    await assert.rejects(rpc('review_question', id1, true), mt('same_reviewer'));
    const n0 = (await q(`select count(*)::int as n from questions`))[0].n;
    await assert.rejects(rpcJson('import_questions', [{ statement: 'Q ?', category: 'logic', level: 1, choices: ['a', 'b'], correct: 0, author: 'Awa', reviewer: ' awa ' }]), mt('import_invalid:1:same_author_reviewer'));
    assert.equal((await q(`select count(*)::int as n from questions`))[0].n, n0);
    const n = await rpcJson('import_questions', [
      { statement: 'Importée 1 ?', category: 'Logique', level: 1, choices: ['a', 'b', 'c'], correct: 2, author: 'Awa', reviewer: 'Koffi' },
      { statement: 'Importée 2 ?', category: 'digital', level: 3, choices: ['a', 'b'], correct: 0, author: 'Awa', reviewer: 'Koffi' }]);
    assert.equal(n, 2);
  });
  assert.equal((await q(`select count(*)::int as n from question_keys`))[0].n, 33);
  await as(U.actmgr2, async () => { assert.equal((await rpc('review_question', id1, true)).ok, true); });
  assert.equal((await q(`select status from questions where id = $1`, [id1]))[0].status, 'approved');
  keys = Object.fromEntries((await q(`select question_id, choice_id from question_keys`)).map((r) => [r.question_id, r.choice_id]));
});

async function takeTest(uid, mode) {
  return as(uid, async () => {
    const st = await rpc('start_attempt', act);
    for (const qu of st.questions) {
      const good = keys[qu.id]; const wrong = qu.choices.find((c) => c.id !== good).id;
      const pick = mode === 'all' ? good : mode === 'medium' ? (qu.level === 2 ? good : null) : null;
      if (pick) assert.equal((await rpc('save_answer', st.id, qu.id, pick)).ok, true);
      else if (mode === 'wrong') await rpc('save_answer', st.id, qu.id, wrong);
    }
    return st;
  });
}

test('activité : réglages, publication, verrouillage après l’ouverture, tirage sans clés', async () => {
  await as(U.actmgr, async () => {
    act = await rpcJson('save_activity', { title: 'Test d’entrée', opens_at: new Date(Date.now() - 3600e3).toISOString(),
      closes_at: new Date(Date.now() + 7200e3).toISOString(), max_duration_minutes: 60, max_attempts: 1,
      easy_count: 3, medium_count: 2, hard_count: 1,
      main_start: new Date(Date.now() - 3600e3).toISOString(), main_end: new Date(Date.now() + 3600e3).toISOString(),
      makeup_start: new Date(Date.now() + 86400e3).toISOString(), makeup_end: new Date(Date.now() + 93600e3).toISOString() });
    await assert.rejects(q(`update activities set status = 'published' where id = $1`, [act]), /permission denied/);
    assert.equal((await rpc('publish_activity', act)).ok, true);
    await assert.rejects(rpcJson('save_activity', { id: act, title: 'Modifié', max_duration_minutes: 90 }), mt('settings_locked'));
  });
  await as(U.g1, async () => {
    const s0 = await rpc('test_status');
    assert.equal(s0.state, 'open'); assert.equal(s0.activity.max_duration_minutes, 60);
    const st = await rpc('start_attempt', act);
    assert.equal(st.questions.length, 6); assert.equal(st.status, 'in_progress');
    assert.ok(!/correct|"key"/.test(JSON.stringify(st)), 'aucune clé dans le tirage');
    assert.equal((await rpc('start_attempt', act)).id, st.id, 'reprise de la tentative en cours');
    assert.equal((await q(`select count(*)::int as n from attempts`))[0].n, 0, 'aucun accès direct aux tentatives');
    assert.deepEqual(st.questions.map((x) => x.level), [1, 1, 1, 2, 2, 3]);
  });
});

test('test : chronomètre serveur, réponse après expiration refusée, soumission de secours, notation côté serveur', async () => {
  // g1 : tout juste ; g2 : tout juste ; m1 : seulement les 2 questions moyennes ; m2 : tentative expirée ; m5 et g3 : voir plus bas
  await takeTest(U.g1, 'all'); await takeTest(U.g2, 'all'); await takeTest(U.m1, 'medium');
  const rows = await q(`select user_id, id from attempts`);
  for (const uid of [U.g1, U.g2, U.m1]) {
    const a = rows.find((r) => r.user_id === uid);
    const x = (await q(`select aq.question_id, c.id as choice from attempt_questions aq join question_choices c on c.question_id = aq.question_id where aq.attempt_id = $1 limit 1`, [a.id]))[0];
    await as(uid, async () => {
      const st = await rpc('submit_attempt', a.id);
      assert.equal(st.status, 'submitted'); assert.deepEqual(st.questions, []);
      assert.equal((await rpc('save_answer', a.id, x.question_id, x.choice)).error, 'finished');
    });
  }
  assert.deepEqual((await q(`select user_id, score from attempts order by score desc`)).map((r) => r.score), [10, 10, 4]);
  // m2 : démarre puis l'heure de fin passe
  const st2 = await takeTest(U.m2, 'none');
  await q(`update attempts set ends_at = now() - interval '1 minute' where id = $1`, [st2.id]);
  await as(U.m2, async () => {
    const r = await rpc('save_answer', st2.id, st2.questions[0].id, st2.questions[0].choices[0].id);
    assert.deepEqual([r.ok, r.error], [false, 'expired']);
    assert.equal((await rpc('test_status')).state, 'done');
  });
  assert.equal((await q(`select status from attempts where id = $1`, [st2.id]))[0].status, 'auto_submitted');
  // g3 (sans équipe) : tentative expirée mais jamais soumise, rattrapée par la soumission de secours au calcul des notes
  const st3 = await takeTest(U.g3, 'wrong');
  await q(`update attempts set ends_at = now() - interval '2 minutes' where id = $1`, [st3.id]);
  await as(U.regmgr, async () => await assert.rejects(rpc('compute_results', act), mt('forbidden')));
});

test('équipes B : la 4e personne est absente (note 0, durée maximale), les autres passent le test', async () => {
  await takeTest(U.g4, 'all'); await takeTest(U.g5, 'all'); await takeTest(U.m4, 'medium');
  const r = await q(`select id, user_id from attempts where user_id in ($1, $2, $3)`, [U.g4, U.g5, U.m4]);
  for (const a of r) await as(a.user_id, async () => await rpc('submit_attempt', a.id));
  // durées : A = 600 + 700 + 800 + (m2 expirée) ; B = 500 + 500 + 600 + absent (3600)
  const set = (u, d) => q(`update attempts set duration_seconds = $2 where user_id = $1`, [u, d]);
  await set(U.g1, 600); await set(U.g2, 700); await set(U.m1, 800); await set(U.m2, 3600);
  await set(U.g4, 500); await set(U.g5, 500); await set(U.m4, 600);
});

test('résultats : moyenne sur quatre, départage par la durée, notes invisibles avant publication, visibles après', async () => {
  await as(U.g1, async () => assert.deepEqual(await rpc('my_results'), { published: false }));
  await as(U.admin, async () => {
    assert.equal(await rpc('compute_results', act), 2);
    const rows = await q(`select t.name, r.score::float as score, r.total_duration_seconds as dur, r.rank from team_results r join teams t on t.id = r.team_id order by r.rank`);
    assert.deepEqual(rows.map((r) => [r.name, r.score, r.dur, r.rank]), [['Les Cosmos', 6, 5200, 1], ['Les Lionnes', 6, 5700, 2]]);
  });
  assert.equal((await q(`select status from attempts where user_id = $1`, [U.g3]))[0].status, 'auto_submitted', 'soumission de secours');
  await as(U.regmgr, async () => await assert.rejects(rpc('publish_results', act), mt('forbidden')));
  await as(U.admin, async () => assert.equal((await rpc('publish_results', act)).ok, true));
  await as(U.g1, async () => {
    const r = await rpc('my_results');
    assert.deepEqual([r.published, r.my_score, r.my_max, r.team_score, r.team_rank, r.team_count], [true, 10, 10, 6, 2, 2]);
    assert.ok(!JSON.stringify(r).includes('Prenomg2'), 'jamais les notes ou noms des coéquipiers');
    assert.equal((await q(`select count(*)::int as n from team_results`))[0].n, 0);
  });
  await as(U.m5, async () => { const r = await rpc('my_results'); assert.equal(r.took_test, false); assert.equal(r.my_score, 0); });
  assert.equal((await q(`select count(*)::int as n from audit_log where action = 'results.publish'`))[0].n, 1);
});

test('sélection : vérifications par le Responsable des inscriptions, décision par l’administration, dans l’ordre du classement', async () => {
  await as(U.admin, async () => await assert.rejects(rpc('record_selection', teamB, 'selected'), mt('checks_required')));
  await as(U.actmgr, async () => await assert.rejects(rpc('record_checks', teamB, true, true, true), mt('forbidden')));
  await as(U.regmgr, async () => {
    assert.equal((await rpc('record_checks', teamB, true, true, false, 'Doute sur une copie')).ok, true);
    await assert.rejects(rpc('record_selection', teamB, 'selected'), mt('forbidden'), 'le Responsable des inscriptions ne décide pas');
  });
  await as(U.admin, async () => await assert.rejects(rpc('record_selection', teamB, 'selected'), mt('checks_required')));
  await as(U.regmgr, async () => { await rpc('record_checks', teamB, true, true, true); await rpc('record_checks', teamA, true, true, true); });
  await as(U.admin, async () => {
    await assert.rejects(rpc('record_selection', teamA, 'selected'), mt('rank_order'), 'Les Cosmos (rang 1) doivent être décidés avant Les Lionnes (rang 2)');
    await assert.rejects(rpc('record_selection', teamB, 'not_selected'), mt('must_select'), 'trois vérifications réussies et une place libre : on ne refuse pas');
    assert.equal((await rpc('record_selection', teamB, 'selected')).ok, true);
    await assert.rejects(rpc('record_selection', teamA, 'selected'), mt('selection_full'));
    assert.equal((await rpc('record_selection', teamA, 'not_selected')).ok, true, 'refus possible : plus de place (1 équipe retenue)');
  });
  await as(U.g4, async () => assert.equal((await rpc('my_results')).decision, 'selected'));
  await as(U.g1, async () => assert.equal((await rpc('my_results')).decision, 'not_selected'));
});

test('documents : réservés aux équipes sélectionnées, accès administrateur par ticket tracé et expirant', async () => {
  const path = (uid, ext = 'pdf') => `${uid}/${crypto.randomUUID()}.${ext}`;
  const p4 = path(U.g4);
  await as(U.g1, async () => {
    await assert.rejects(q(`insert into storage.objects (bucket_id, name, owner) values ('documents', $1, $2)`, [path(U.g1), U.g1]), /row-level security/);
    await assert.rejects(rpc('register_document', 'school_proof', path(U.g1)), mt('not_selected'));
  });
  await as(U.g5, async () => await assert.rejects(q(`insert into storage.objects (bucket_id, name, owner) values ('documents', $1, $2)`, [p4, U.g5]), /row-level security/));
  await as(U.g4, async () => {
    await q(`insert into storage.objects (bucket_id, name, owner) values ('documents', $1, $2)`, [p4, U.g4]);
    await assert.rejects(rpc('register_document', 'school_proof', path(U.g5)), mt('invalid_path'));
    await assert.rejects(rpc('register_document', 'parental_authorization', p4), mt('not_required'));
    assert.equal((await rpc('register_document', 'school_proof', p4)).ok, true);
    const pc = path(U.g4, 'png'); await q(`insert into storage.objects (bucket_id, name, owner) values ('documents', $1, $2)`, [pc, U.g4]);
    await rpc('register_document', 'id_or_cmu', pc);
    const mine = await rpc('my_documents'); assert.equal(mine.eligible, true); assert.equal(mine.items.length, 2);
  });
  await as(U.regmgr, async () => await q(`update profiles set is_minor = true where id = $1`, [U.g5]));
  await as(U.g5, async () => assert.equal((await rpc('my_documents')).items.length, 3));
  const doc = (await q(`select id from documents where kind = 'school_proof'`))[0].id;
  await as(U.regmgr, async () => {
    const list = await q(`select kind from admin_documents`); assert.deepEqual(list.map((r) => r.kind), ['school_proof'], 'la CNI ou carte CMU ne figure dans aucune liste');
    assert.equal((await q(`select count(*)::int as n from storage.objects`))[0].n, 0, 'sans ticket, aucun fichier lisible');
    const o = await rpc('open_document', doc);
    assert.equal(o.path, p4);
    assert.equal((await q(`select count(*)::int as n from storage.objects where name = $1`, [p4]))[0].n, 1);
  });
  await as(U.admin, async () => assert.equal((await q(`select count(*)::int as n from storage.objects where name = $1`, [p4]))[0].n, 0, 'le ticket est personnel'));
  await as(U.g5, async () => assert.equal((await q(`select count(*)::int as n from storage.objects where name = $1`, [p4]))[0].n, 0, 'jamais le fichier d’une autre personne'));
  await q(`update document_access_grants set expires_at = now() - interval '1 minute'`);
  await as(U.regmgr, async () => assert.equal((await q(`select count(*)::int as n from storage.objects where name = $1`, [p4]))[0].n, 0, 'lien expiré'));
  assert.equal((await q(`select count(*)::int as n from audit_log where action = 'document.open'`))[0].n, 1);
  await as(U.regmgr, async () => {
    await assert.rejects(rpc('review_document', doc, 'refused', ''), mt('reason_required'));
    assert.equal((await rpc('review_document', doc, 'validated')).ok, true);
  });
  await as(U.g4, async () => {
    const pn = path(U.g4);
    await q(`insert into storage.objects (bucket_id, name, owner) values ('documents', $1, $2)`, [pn, U.g4]);
    await assert.rejects(rpc('register_document', 'school_proof', pn), mt('already_validated'));
  });
  await q(`update documents set delete_after = current_date - 1`);
  await as(U.admin, async () => {
    const due = await rpc('due_documents'); assert.equal(due.length, 2);
    assert.equal(await q(`select public.confirm_document_purge($1::uuid[]) as n`, [`{${due.map((d) => d.id).join(',')}}`]).then((r) => r[0].n), 2);
  });
  assert.equal((await q(`select count(*)::int as n from audit_log where action = 'document.purge'`))[0].n, 1);
});

test('délégué : totaux seulement, aucun nom, aucune note, aucun accès aux données des candidats', async () => {
  const inst = (await q(`select institution_id from user_roles where user_id = $1`, [U.delegate]))[0].institution_id;
  await as(U.admin, async () => await rpc('allocate_flyers', inst, 100));
  await as(U.delegate, async () => {
    assert.equal((await rpc('declare_flyers', 30)).ok, true);
    await assert.rejects(rpc('declare_flyers', 100), mt('not_enough_flyers'));
    assert.equal((await rpc('add_caravan_action', new Date().toISOString().slice(0, 10), 'Campus test', 25)).ok, true);
    const d = await rpc('delegate_dashboard');
    assert.deepEqual([d.allocated, d.distributed, d.left, d.registered, d.actions.length], [100, 30, 70, 10, 1]);
    assert.ok(!/Nom[GM]\d|@test\.mixte/.test(JSON.stringify(d)), 'aucune donnée personnelle');
    for (const t of ['attempts', 'team_results', 'teams', 'documents', 'selection_decisions', 'team_members'])
      assert.equal((await q(`select count(*)::int as n from ${t}`))[0].n, 0, t);
    assert.deepEqual((await q(`select id from profiles`)).map((r) => r.id), [U.delegate], 'seulement son propre profil');
  });
  await as(U.g1, async () => await assert.rejects(rpc('delegate_dashboard'), mt('forbidden')));
});

test('Responsable des activités : aucune donnée personnelle, suivi anonyme', async () => {
  await as(U.actmgr, async () => {
    for (const t of ['documents', 'team_members', 'selection_decisions'])
      assert.equal((await q(`select count(*)::int as n from ${t}`))[0].n, 0, t);
    assert.equal((await q(`select count(*)::int as n from profiles`))[0].n, 1, 'seulement son propre profil');
    const cols = (await q(`select * from attempt_progress limit 1`)).map((r) => Object.keys(r))[0];
    assert.ok(cols.includes('anon_id') && !cols.includes('user_id'));
    assert.ok((await q(`select count(*)::int as n from attempt_progress`))[0].n >= 8);
  });
});

test('rattrapage : seule la personne autorisée accède à la session de rattrapage', async () => {
  let act2;
  await as(U.actmgr, async () => {
    act2 = await rpcJson('save_activity', { title: 'Test de rattrapage', opens_at: new Date(Date.now() - 3 * 86400e3).toISOString(),
      closes_at: new Date(Date.now() + 86400e3).toISOString(), max_duration_minutes: 30, max_attempts: 1, easy_count: 3, medium_count: 2, hard_count: 1,
      main_start: new Date(Date.now() - 3 * 86400e3).toISOString(), main_end: new Date(Date.now() - 2 * 86400e3).toISOString(),
      makeup_start: new Date(Date.now() - 3600e3).toISOString(), makeup_end: new Date(Date.now() + 3600e3).toISOString() });
    await rpc('publish_activity', act2);
  });
  await as(U.regmgr, async () => {
    const c = await rpc('makeup_candidates', act2);
    assert.ok(c.length >= 8 && c.every((x) => x.granted === false));
    await assert.rejects(rpc('grant_makeup', act2, U.g1, 'ok'), mt('reason_required'));
    assert.equal((await rpc('grant_makeup', act2, U.g1, 'Absence justifiée par certificat')).ok, true);
  });
  await as(U.g2, async () => { assert.equal((await rpc('test_status')).state, 'closed'); await assert.rejects(rpc('start_attempt', act2), mt('not_open')); });
  await as(U.g1, async () => {
    assert.equal((await rpc('test_status')).state, 'open');
    const st = await rpc('start_attempt', act2); assert.equal(st.questions.length, 6);
  });
  await as(U.admin, async () => {
    const att = (await q(`select id from attempts where activity_id = $1`, [act2]))[0].id;
    await assert.rejects(rpc('cancel_attempt', att, ''), mt('reason_required'));
    assert.equal((await rpc('cancel_attempt', att, 'Problème technique constaté')).ok, true);
  });
});

test('profil : genre figé après complétion, téléphone contrôlé ; journal d’audit immuable pour tous', async () => {
  await as(U.g1, async () => {
    await assert.rejects(q(`update profiles set gender = 'M' where id = $1`, [U.g1]), mt('gender_locked'));
    await assert.rejects(q(`update profiles set phone = 'abc' where id = $1`, [U.g1]), /check constraint/);
    await assert.rejects(q(`update profiles set email = 'x@y.z', completed_at = null where id = $1`, [U.g1]), /permission denied/);
  });
  await as(U.regmgr, async () => await q(`update profiles set field_of_study = 'Réseaux' where id = $1`, [U.g1]));
  await assert.rejects(q(`update audit_log set action = 'x'`), mt('immutable'));
  await assert.rejects(q(`delete from audit_log`), mt('immutable'));
  await assert.rejects(q(`truncate audit_log`), mt('immutable'));
  await as(U.superadm, async () => {
    await assert.rejects(q(`delete from audit_log`), /permission denied/);
    assert.ok((await q(`select count(*)::int as n from audit_log`))[0].n > 10);
  });
  await as(U.auditor, async () => assert.ok((await q(`select count(*)::int as n from audit_log`))[0].n > 10));
  await as(U.g1, async () => assert.equal((await q(`select count(*)::int as n from audit_log`))[0].n, 0));
});

test('paramètres du dossier de cadrage : 16 localités, partenaires, 2 h au maximum, code désactivable, origine par QR', async () => {
  assert.deepEqual((await q(`select name from localities where is_eligible order by name`)).map((r) => r.name).filter((n) => ['Dabou', 'Grand-Bassam', 'Jacqueville'].includes(n)), ['Dabou', 'Grand-Bassam', 'Jacqueville']);
  assert.equal((await q(`select count(*)::int as n from localities where is_eligible`))[0].n, 16);
  const uvci = (await q(`select is_partner, is_distance from institutions where name = 'UVCI'`))[0];
  assert.deepEqual([uvci.is_partner, uvci.is_distance], [true, true]);
  assert.deepEqual((await q(`select team_size, girls_per_team, boys_per_team, selection_size > 0 as ok from editions where is_current`))[0].team_size, 4);
  await as(U.actmgr, async () => await assert.rejects(rpcJson('save_activity', { title: 'Trop long', opens_at: new Date().toISOString(), closes_at: new Date(Date.now() + 3600e3).toISOString(), max_duration_minutes: 180, main_start: new Date().toISOString(), main_end: new Date(Date.now() + 3600e3).toISOString(), easy_count: 1 }), mt('invalid_duration')));
  await q(`update editions set registration_closes_at = now() + interval '30 days', selection_size = 10 where is_current`);
  await as(U.g1, async () => assert.equal((await rpc('set_team_code_active', false)).code_active, false));
  await as(U.m3, async () => assert.equal((await rpc('join_team', codeA)).error, 'too_many_attempts'));
  await q(`delete from team_code_attempts`);
  await as(U.g1, async () => assert.equal((await rpc('set_team_code_active', true)).code_active, true));
  await as(U.g2, async () => await assert.rejects(rpc('set_team_code_active', false), mt('forbidden')));
  await as(U.g3, async () => {
    await q(`update profiles set referral = ' D-AB12cd34 !' where id = $1`, [U.g3]);
    assert.equal((await q(`select referral from profiles where id = $1`, [U.g3]))[0].referral, 'd-ab12cd34');
  });
  const inst = (await q(`select institution_id from user_roles where user_id = $1`, [U.delegate]))[0].institution_id;
  await q(`update profiles set referral = $2 where id = $1`, [U.g1, 'd-' + U.delegate.replace(/-/g, '').slice(0, 8)]);
  await as(U.delegate, async () => { const d = await rpc('delegate_dashboard'); assert.match(d.ref, /^d-[0-9a-f]{8}$/); assert.equal(d.via_qr, 1); });
  void inst;
});

test('double authentification : les rôles administratifs exigent le niveau aal2, pas les participants ni les délégués', async () => {
  await db.exec(`select set_config('app.mfa_optional', 'off', false);`);
  try {
    await as(U.admin, async () => await assert.rejects(rpc('admin_dashboard'), mt('forbidden'), 'administrateur en aal1 : refusé'));
    await as(U.actmgr, async () => assert.equal((await q(`select count(*)::int as n from questions`))[0].n, 0, 'et aucune ligne lisible'));
    await as(U.g1, async () => assert.ok(await rpc('my_team'), 'le participant n’est pas concerné'));
    await as(U.delegate, async () => assert.ok((await rpc('delegate_dashboard')).institution));
    await db.exec(`select set_config('request.jwt.claims', '{"aal":"aal2"}', false);`);
    await as(U.admin, async () => assert.ok((await rpc('admin_dashboard')).registered >= 10, 'aal2 : accès accordé'));
    await db.exec(`select set_config('request.jwt.claims', '{"aal":"aal1"}', false);`);
    await as(U.admin, async () => await assert.rejects(rpc('admin_dashboard'), mt('forbidden')));
  } finally { await db.exec(`select set_config('app.mfa_optional', 'on', false); select set_config('request.jwt.claims', '', false);`); }
});
