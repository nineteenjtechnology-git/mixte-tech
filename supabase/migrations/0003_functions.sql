-- Mixte-Tech : fonctions serveur privilégiées (SECURITY DEFINER).
-- Ce sont les seuls chemins pour les actions sensibles. Chacune vérifie l'identité et le rôle de
-- l'appelant, contrôle les règles métier et écrit dans le journal d'audit.
-- Les erreurs portent un code "mt:..." que l'interface traduit en message clair.

-- ================================================================ Aides internes (schéma app)
create function app.name_of(p_user uuid) returns text language sql stable security definer
set search_path = public, app as $$
  select coalesce(nullif(trim(coalesce(last_name, '') || ' ' || coalesce(first_names, '')), ''), email)
  from public.profiles where id = p_user $$;

-- Retire une personne d'une équipe ; transfert du rôle de capitaine ou dissolution si elle était seule.
create function app.drop_member(p_team uuid, p_user uuid) returns void language plpgsql security definer
set search_path = public, app as $$
declare v_next uuid;
begin
  delete from public.team_members where team_id = p_team and user_id = p_user;
  if not found then raise exception 'mt:not_member'; end if;
  if not exists (select 1 from public.team_members where team_id = p_team) then
    delete from public.teams where id = p_team;
    return;
  end if;
  if exists (select 1 from public.teams where id = p_team and captain_id = p_user) then
    select user_id into v_next from public.team_members where team_id = p_team order by joined_at, user_id limit 1;
    update public.teams set captain_id = v_next where id = p_team;
    update public.team_members set is_captain = (user_id = v_next) where team_id = p_team;
  end if;
end $$;

create function app.is_selected(p_user uuid) returns boolean language sql stable security definer
set search_path = public, app as $$
  select exists (select 1 from public.team_members tm
    join public.selection_decisions d on d.team_id = tm.team_id
    join public.activities a on a.id = d.activity_id
    where tm.user_id = p_user and d.decision = 'selected' and a.status = 'results_published') $$;

-- ================================================================ Charte
create function public.accept_charter(p_image_rights boolean default false) returns jsonb
language plpgsql security definer set search_path = public, app as $$
begin
  if auth.uid() is null then raise exception 'mt:forbidden'; end if;
  if not exists (select 1 from public.profiles where id = auth.uid() and completed_at is not null) then
    raise exception 'mt:profile_incomplete'; end if;
  insert into public.charter_acceptances (user_id, charter_version_id, image_rights)
  select auth.uid(), id, coalesce(p_image_rights, false) from public.charter_versions where is_current
  on conflict (user_id, charter_version_id) do nothing;
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ Équipes
create function public.my_team() returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
declare v_tid uuid := app.my_team_id(); v_t public.teams; v_ed public.editions; v_f int; v_m int;
begin
  if v_tid is null then return null; end if;
  select * into v_t from public.teams where id = v_tid;
  select * into v_ed from public.editions where id = v_t.edition_id;
  select count(*) filter (where gender = 'F'), count(*) filter (where gender = 'M')
    into v_f, v_m from public.team_members where team_id = v_tid;
  return jsonb_build_object(
    'id', v_t.id, 'name', v_t.name, 'status', app.team_state(v_tid), 'team_size', v_ed.team_size,
    'locked', app.teams_locked(v_ed, v_t), 'is_captain', v_t.captain_id = auth.uid(),
    'members', (select coalesce(jsonb_agg(jsonb_build_object(
        'user_id', m.user_id, 'name', app.name_of(m.user_id), 'gender', m.gender,
        'is_captain', m.is_captain, 'is_me', m.user_id = auth.uid())
        order by m.is_captain desc, m.joined_at), '[]'::jsonb)
      from public.team_members m where m.team_id = v_tid),
    'free', jsonb_build_object('F', greatest(v_ed.girls_per_team - v_f, 0), 'M', greatest(v_ed.boys_per_team - v_m, 0)),
    'code', case when v_t.captain_id = auth.uid() then (select code from public.team_codes where team_id = v_tid) end,
    'code_active', case when v_t.captain_id = auth.uid() then (select active from public.team_codes where team_id = v_tid) end);
end $$;

create function public.create_team(p_name text) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_uid uuid := auth.uid(); v_ed public.editions; v_prof public.profiles; v_team uuid;
begin
  if v_uid is null then raise exception 'mt:forbidden'; end if;
  select * into v_ed from public.editions where is_current;
  if v_ed.id is null then raise exception 'mt:no_edition'; end if;
  if not app.reg_open(v_ed) then raise exception 'mt:registration_closed'; end if;
  select * into v_prof from public.profiles where id = v_uid;
  if v_prof.completed_at is null then raise exception 'mt:profile_incomplete'; end if;
  if not app.charter_ok(v_uid) then raise exception 'mt:charter_required'; end if;
  if exists (select 1 from public.team_members where user_id = v_uid and edition_id = v_ed.id) then
    raise exception 'mt:already_in_team'; end if;
  p_name := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  if char_length(p_name) not between 3 and 40 then raise exception 'mt:invalid_name'; end if;
  begin
    insert into public.teams (edition_id, name, captain_id) values (v_ed.id, p_name, v_uid) returning id into v_team;
  exception when unique_violation then raise exception 'mt:name_taken';
  end;
  insert into public.team_members (team_id, user_id, edition_id, gender, is_captain)
    values (v_team, v_uid, v_ed.id, v_prof.gender, true);
  insert into public.team_codes (team_id, code) values (v_team, app.new_team_code());
  perform app.log('team.create', 'teams', v_team::text, null, jsonb_build_object('name', p_name));
  return public.my_team();
end $$;

-- Retourne {ok:false, error} plutôt que de lever une erreur, pour conserver la trace des essais.
create function public.join_team(p_code text) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_uid uuid := auth.uid(); v_ed public.editions; v_prof public.profiles; v_code text;
        v_tid uuid; v_team public.teams; v_f int; v_m int;
begin
  if v_uid is null then raise exception 'mt:forbidden'; end if;
  select * into v_ed from public.editions where is_current;
  if v_ed.id is null or not app.reg_open(v_ed) then return jsonb_build_object('ok', false, 'error', 'registration_closed'); end if;
  select * into v_prof from public.profiles where id = v_uid;
  if v_prof.completed_at is null then return jsonb_build_object('ok', false, 'error', 'profile_incomplete'); end if;
  if not app.charter_ok(v_uid) then return jsonb_build_object('ok', false, 'error', 'charter_required'); end if;
  if exists (select 1 from public.team_members where user_id = v_uid and edition_id = v_ed.id) then
    return jsonb_build_object('ok', false, 'error', 'already_in_team'); end if;
  if (select count(*) from public.team_code_attempts
      where user_id = v_uid and not success and attempted_at > now() - interval '15 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'too_many_attempts'); end if;
  v_code := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  select tc.team_id into v_tid from public.team_codes tc join public.teams t on t.id = tc.team_id
    where replace(tc.code, '-', '') = v_code and tc.active and t.edition_id = v_ed.id;
  if v_tid is null then
    insert into public.team_code_attempts (user_id, success) values (v_uid, false);
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;
  select * into v_team from public.teams where id = v_tid for update;        -- opération atomique
  if app.teams_locked(v_ed, v_team) then
    insert into public.team_code_attempts (user_id, success) values (v_uid, false);
    return jsonb_build_object('ok', false, 'error', 'invalid_code');
  end if;
  select count(*) filter (where gender = 'F'), count(*) filter (where gender = 'M')
    into v_f, v_m from public.team_members where team_id = v_tid;
  if v_f + v_m >= v_ed.team_size then return jsonb_build_object('ok', false, 'error', 'team_full'); end if;
  if (v_prof.gender = 'F' and v_f >= v_ed.girls_per_team) or (v_prof.gender = 'M' and v_m >= v_ed.boys_per_team) then
    return jsonb_build_object('ok', false, 'error', 'no_slot_for_gender', 'gender', v_prof.gender); end if;
  insert into public.team_members (team_id, user_id, edition_id, gender) values (v_tid, v_uid, v_ed.id, v_prof.gender);
  insert into public.team_code_attempts (user_id, success) values (v_uid, true);
  perform app.log('team.join', 'teams', v_tid::text, null, jsonb_build_object('user', v_uid));
  return jsonb_build_object('ok', true, 'team', public.my_team());
end $$;

create function public.remove_member(p_user uuid) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_tid uuid := app.my_team_id(); v_t public.teams; v_ed public.editions;
begin
  if v_tid is null then raise exception 'mt:no_team'; end if;
  select * into v_t from public.teams where id = v_tid for update;
  select * into v_ed from public.editions where id = v_t.edition_id;
  if v_t.captain_id <> auth.uid() then raise exception 'mt:forbidden'; end if;
  if app.teams_locked(v_ed, v_t) then raise exception 'mt:team_locked'; end if;
  if p_user = auth.uid() then raise exception 'mt:cannot_remove_captain'; end if;
  perform app.drop_member(v_tid, p_user);
  insert into public.notifications (user_id, kind, body) values (p_user, 'team.removed',
    'Le capitaine de l’équipe « ' || v_t.name || ' » vous a retiré de l’équipe. Vous pouvez rejoindre une autre équipe avec un code.');
  perform app.log('team.remove_member', 'teams', v_tid::text, jsonb_build_object('user', p_user), null);
  return public.my_team();
end $$;

create function public.leave_team() returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_tid uuid := app.my_team_id(); v_t public.teams; v_ed public.editions;
begin
  if v_tid is null then raise exception 'mt:no_team'; end if;
  select * into v_t from public.teams where id = v_tid for update;
  select * into v_ed from public.editions where id = v_t.edition_id;
  if app.teams_locked(v_ed, v_t) then raise exception 'mt:team_locked'; end if;
  perform app.drop_member(v_tid, auth.uid());
  perform app.log('team.leave', 'teams', v_tid::text, jsonb_build_object('user', auth.uid()), null);
  return jsonb_build_object('ok', true);
end $$;

create function public.dissolve_team() returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_tid uuid := app.my_team_id(); v_t public.teams; v_ed public.editions;
begin
  if v_tid is null then raise exception 'mt:no_team'; end if;
  select * into v_t from public.teams where id = v_tid for update;
  select * into v_ed from public.editions where id = v_t.edition_id;
  if v_t.captain_id <> auth.uid() then raise exception 'mt:forbidden'; end if;
  if app.teams_locked(v_ed, v_t) then raise exception 'mt:team_locked'; end if;
  insert into public.notifications (user_id, kind, body)
    select user_id, 'team.dissolved', 'L’équipe « ' || v_t.name || ' » a été dissoute. Vous pouvez rejoindre ou créer une autre équipe.'
    from public.team_members where team_id = v_tid and user_id <> auth.uid();
  delete from public.teams where id = v_tid;
  perform app.log('team.dissolve', 'teams', v_tid::text, jsonb_build_object('name', v_t.name), null);
  return jsonb_build_object('ok', true);
end $$;

create function public.regenerate_team_code() returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_tid uuid := app.my_team_id();
begin
  if v_tid is null or not app.is_captain(v_tid) then raise exception 'mt:forbidden'; end if;
  update public.team_codes set code = app.new_team_code(), active = true, regenerated_at = now() where team_id = v_tid;
  perform app.log('team.regenerate_code', 'teams', v_tid::text);
  return public.my_team();
end $$;

-- Code désactivé : plus personne ne peut rejoindre avec lui (message neutre : code invalide ou inactif).
create function public.set_team_code_active(p_active boolean) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_tid uuid := app.my_team_id();
begin
  if v_tid is null or not app.is_captain(v_tid) then raise exception 'mt:forbidden'; end if;
  update public.team_codes set active = coalesce(p_active, true) where team_id = v_tid;
  perform app.log('team.code_active', 'teams', v_tid::text, null, jsonb_build_object('active', p_active));
  return public.my_team();
end $$;

-- Dérogation de composition par l'administration, après verrouillage : motif obligatoire, trace.
create function public.team_exception(p_team uuid, p_user uuid, p_action text, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, app as $$
declare v_ed public.editions; v_prof public.profiles;
begin
  perform app.need('admin', 'super_admin');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'mt:reason_required'; end if;
  select * into v_ed from public.editions where is_current;
  if p_action = 'add' then
    select * into v_prof from public.profiles where id = p_user and completed_at is not null;
    if not found then raise exception 'mt:profile_incomplete'; end if;
    if exists (select 1 from public.team_members where user_id = p_user and edition_id = v_ed.id) then raise exception 'mt:already_in_team'; end if;
    if (select count(*) from public.team_members where team_id = p_team) >= v_ed.team_size then raise exception 'mt:team_full'; end if;
    insert into public.team_members (team_id, user_id, edition_id, gender) values (p_team, p_user, v_ed.id, v_prof.gender);
  elsif p_action = 'remove' then
    perform app.drop_member(p_team, p_user);
  else raise exception 'mt:invalid_action';
  end if;
  perform app.log('team.exception.' || p_action, 'teams', p_team::text, null,
    jsonb_build_object('user', p_user), jsonb_build_object('reason', p_reason));
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ Test d'entrée
create function app.slot_for(p_activity uuid, p_user uuid) returns text language plpgsql stable
security definer set search_path = public, app as $$
declare s public.activity_slots;
begin
  select * into s from public.activity_slots where activity_id = p_activity and kind = 'main';
  if found and now() >= s.starts_at and now() < s.ends_at then return 'main'; end if;
  select * into s from public.activity_slots where activity_id = p_activity and kind = 'makeup';
  if found and now() >= s.starts_at and now() < s.ends_at
     and exists (select 1 from public.makeup_authorizations where activity_id = p_activity and user_id = p_user) then
    return 'makeup'; end if;
  return null;
end $$;

-- Corrige et note une tentative côté serveur. La fin est toujours bornée par l'heure de fin calculée.
create function app.finish_attempt(p_id uuid, p_status text) returns void language plpgsql
security definer set search_path = public, app as $$
declare a public.attempts; v_end timestamptz; v_score int;
begin
  select * into a from public.attempts where id = p_id and status = 'in_progress' for update;
  if not found then return; end if;
  v_end := least(now(), a.ends_at);
  select coalesce(sum(aq.points), 0) into v_score
  from public.attempt_answers x
  join public.attempt_questions aq on aq.attempt_id = x.attempt_id and aq.question_id = x.question_id
  join public.question_keys k on k.question_id = x.question_id and k.choice_id = x.choice_id
  where x.attempt_id = a.id;
  update public.attempts set status = p_status, submitted_at = v_end, score = v_score,
    duration_seconds = greatest(0, extract(epoch from (v_end - a.started_at))::int) where id = a.id;
end $$;

-- Soumission de secours : toute tentative dont l'heure de fin est passée est soumise,
-- même si la tâche planifiée a échoué (appelée avant le calcul des notes et à la publication).
create function app.auto_submit_expired() returns int language plpgsql security definer
set search_path = public, app as $$
declare r record; n int := 0;
begin
  for r in select id from public.attempts where status = 'in_progress' and ends_at < now() loop
    perform app.finish_attempt(r.id, 'auto_submitted'); n := n + 1;
  end loop;
  return n;
end $$;

create function app.attempt_state(p_attempt uuid) returns jsonb language plpgsql stable
security definer set search_path = public, app as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid();
  if not found then return null; end if;
  return jsonb_build_object('id', a.id, 'activity_id', a.activity_id, 'status', a.status, 'attempt_no', a.attempt_no,
    'max_attempts', (select max_attempts from public.activities where id = a.activity_id),
    'started_at', a.started_at, 'ends_at', a.ends_at, 'server_now', now(),
    'questions', case when a.status <> 'in_progress' then '[]'::jsonb else
      (select coalesce(jsonb_agg(jsonb_build_object('position', aq.position, 'id', q.id, 'statement', q.statement,
          'level', q.level, 'points', aq.points, 'category', q.category,
          'choices', (select jsonb_agg(jsonb_build_object('id', c.id, 'label', c.label) order by c.position)
                      from public.question_choices c where c.question_id = q.id),
          'answer', (select x.choice_id from public.attempt_answers x where x.attempt_id = aq.attempt_id and x.question_id = aq.question_id))
          order by aq.position), '[]'::jsonb)
       from public.attempt_questions aq join public.questions q on q.id = aq.question_id where aq.attempt_id = a.id) end);
end $$;

create function public.test_status() returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_uid uuid := auth.uid(); v_a public.activities; v_main public.activity_slots; v_mk public.activity_slots;
        v_att public.attempts; v_slot text; v_n int; v_auth boolean; v_state text;
begin
  if v_uid is null then raise exception 'mt:forbidden'; end if;
  perform app.auto_submit_expired();
  select a.* into v_a from public.activities a join public.editions e on e.id = a.edition_id
    where e.is_current and a.status in ('published', 'results_published') order by a.created_at desc limit 1;
  if not found then return jsonb_build_object('state', 'none', 'server_now', now()); end if;
  select * into v_main from public.activity_slots where activity_id = v_a.id and kind = 'main';
  select * into v_mk from public.activity_slots where activity_id = v_a.id and kind = 'makeup';
  v_auth := exists (select 1 from public.makeup_authorizations where activity_id = v_a.id and user_id = v_uid);
  select * into v_att from public.attempts where activity_id = v_a.id and user_id = v_uid and status <> 'cancelled'
    order by attempt_no desc limit 1;
  select count(*) into v_n from public.attempts where activity_id = v_a.id and user_id = v_uid and status <> 'cancelled';
  v_slot := app.slot_for(v_a.id, v_uid);
  v_state := case
    when v_att.status = 'in_progress' then 'in_progress'
    when v_slot is not null and v_n < v_a.max_attempts then 'open'
    when v_n >= v_a.max_attempts and v_n > 0 then 'done'
    when v_main.starts_at is not null and now() < v_main.starts_at then 'upcoming'
    when v_auth and v_mk.starts_at is not null and now() < v_mk.starts_at then 'upcoming'
    else 'closed' end;
  return jsonb_build_object('state', v_state, 'server_now', now(),
    'results_published', v_a.status = 'results_published',
    'activity', jsonb_build_object('id', v_a.id, 'title', v_a.title,
      'max_duration_minutes', v_a.max_duration_minutes, 'max_attempts', v_a.max_attempts),
    'slot', (select jsonb_build_object('kind', s.kind, 'starts_at', s.starts_at, 'ends_at', s.ends_at)
             from public.activity_slots s where s.activity_id = v_a.id and s.kind = coalesce(v_slot,
               case when v_auth and v_main.ends_at is not null and now() >= v_main.ends_at then 'makeup' else 'main' end)),
    'attempts_used', v_n, 'attempt_id', v_att.id);
end $$;

create function public.start_attempt(p_activity uuid) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_uid uuid := auth.uid(); v_a public.activities; v_slot text; v_n int; v_id uuid; v_pos int := 0; lvl record;
begin
  if v_uid is null then raise exception 'mt:forbidden'; end if;
  select * into v_a from public.activities where id = p_activity and status = 'published';
  if not found then raise exception 'mt:activity_unavailable'; end if;
  perform app.auto_submit_expired();
  select id into v_id from public.attempts where activity_id = p_activity and user_id = v_uid and status = 'in_progress';
  if found then return app.attempt_state(v_id); end if;                       -- reprise
  v_slot := app.slot_for(p_activity, v_uid);
  if v_slot is null then raise exception 'mt:not_open'; end if;
  select count(*) into v_n from public.attempts where activity_id = p_activity and user_id = v_uid and status <> 'cancelled';
  if v_n >= v_a.max_attempts then raise exception 'mt:attempts_exhausted'; end if;
  insert into public.attempts (activity_id, user_id, slot_kind, attempt_no, ends_at)
    values (p_activity, v_uid, v_slot, (select coalesce(max(attempt_no), 0) + 1 from public.attempts where activity_id = p_activity and user_id = v_uid),
            now() + make_interval(mins => v_a.max_duration_minutes))
    returning id into v_id;
  -- Tirage par niveau, réparti entre les catégories.
  for lvl in select * from (values (1, v_a.easy_count), (2, v_a.medium_count), (3, v_a.hard_count)) as t(level, n) where n > 0 loop
    if (select count(*) from public.questions where status = 'approved' and level = lvl.level) < lvl.n then
      raise exception 'mt:bank_too_small'; end if;
    insert into public.attempt_questions (attempt_id, position, question_id, points)
    select v_id, v_pos + row_number() over (order by rk, rnd), id, points
    from (select q.id, q.points, random() as rnd,
                 row_number() over (partition by q.category order by random()) as rk
          from public.questions q where q.status = 'approved' and q.level = lvl.level) s
    order by rk, rnd limit lvl.n;
    v_pos := v_pos + lvl.n;
  end loop;
  perform app.log('attempt.start', 'attempts', v_id::text, null, jsonb_build_object('slot', v_slot));
  return app.attempt_state(v_id);
end $$;

create function public.get_attempt(p_activity uuid) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'mt:forbidden'; end if;
  perform app.auto_submit_expired();
  select id into v_id from public.attempts where activity_id = p_activity and user_id = auth.uid()
    and status <> 'cancelled' order by attempt_no desc limit 1;
  if v_id is null then return null; end if;
  return app.attempt_state(v_id);
end $$;

create function public.save_answer(p_attempt uuid, p_question uuid, p_choice uuid) returns jsonb
language plpgsql security definer set search_path = public, app as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'mt:forbidden'; end if;
  if a.status <> 'in_progress' then return jsonb_build_object('ok', false, 'error', 'finished'); end if;
  if now() > a.ends_at then                                                   -- réponse après l'heure de fin : refusée
    perform app.finish_attempt(a.id, 'auto_submitted');
    return jsonb_build_object('ok', false, 'error', 'expired');
  end if;
  if not exists (select 1 from public.attempt_questions where attempt_id = a.id and question_id = p_question) then
    raise exception 'mt:invalid_question'; end if;
  if not exists (select 1 from public.question_choices where id = p_choice and question_id = p_question) then
    raise exception 'mt:invalid_choice'; end if;
  insert into public.attempt_answers (attempt_id, question_id, choice_id) values (a.id, p_question, p_choice)
    on conflict (attempt_id, question_id) do update set choice_id = excluded.choice_id, answered_at = now();
  return jsonb_build_object('ok', true, 'server_now', now(), 'ends_at', a.ends_at);
end $$;

create function public.submit_attempt(p_attempt uuid) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt and user_id = auth.uid() for update;
  if not found then raise exception 'mt:forbidden'; end if;
  perform app.finish_attempt(a.id, case when now() > a.ends_at then 'auto_submitted' else 'submitted' end);
  perform app.log('attempt.submit', 'attempts', a.id::text);
  return app.attempt_state(a.id);
end $$;

create function public.log_attempt_event(p_attempt uuid, p_kind text) returns void language plpgsql
security definer set search_path = public, app as $$
begin
  if exists (select 1 from public.attempts where id = p_attempt and user_id = auth.uid() and status = 'in_progress')
     and (select count(*) from public.attempt_events where attempt_id = p_attempt) < 200 then
    insert into public.attempt_events (attempt_id, kind) values (p_attempt, p_kind);
  end if;
end $$;

-- ================================================================ Rattrapages et annulations
create function public.makeup_candidates(p_activity uuid) returns jsonb language plpgsql stable
security definer set search_path = public, app as $$
declare v_a public.activities;
begin
  perform app.need('registration_manager', 'admin', 'super_admin');
  select * into v_a from public.activities where id = p_activity;
  if not exists (select 1 from public.activity_slots where activity_id = p_activity and kind = 'main' and ends_at < now()) then
    return '[]'::jsonb; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('user_id', p.id, 'name', app.name_of(p.id), 'email', p.email,
      'team', t.name, 'granted', exists (select 1 from public.makeup_authorizations m where m.activity_id = p_activity and m.user_id = p.id))
      order by t.name, p.last_name), '[]'::jsonb)
    from public.team_members tm join public.profiles p on p.id = tm.user_id join public.teams t on t.id = tm.team_id
    where tm.edition_id = v_a.edition_id
      and not exists (select 1 from public.attempts x where x.activity_id = p_activity and x.user_id = p.id and x.status <> 'cancelled'));
end $$;

create function public.grant_makeup(p_activity uuid, p_user uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public, app as $$
begin
  perform app.need('registration_manager', 'admin', 'super_admin');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'mt:reason_required'; end if;
  if not exists (select 1 from public.activity_slots where activity_id = p_activity and kind = 'makeup') then
    raise exception 'mt:no_makeup_slot'; end if;
  insert into public.makeup_authorizations (activity_id, user_id, reason, granted_by)
    values (p_activity, p_user, btrim(p_reason), auth.uid()) on conflict (activity_id, user_id) do nothing;
  insert into public.notifications (user_id, kind, body)
    values (p_user, 'makeup.granted', 'Un rattrapage du test d’entrée vous a été accordé. Consultez la page du test pour les horaires.');
  return jsonb_build_object('ok', true);
end $$;

create function public.cancel_attempt(p_attempt uuid, p_reason text) returns jsonb language plpgsql
security definer set search_path = public, app as $$
begin
  perform app.need('admin', 'super_admin');
  if char_length(btrim(coalesce(p_reason, ''))) < 5 then raise exception 'mt:reason_required'; end if;
  update public.attempts set status = 'cancelled', cancel_reason = btrim(p_reason) where id = p_attempt and status <> 'cancelled';
  if not found then raise exception 'mt:not_found'; end if;
  perform app.log('attempt.cancel', 'attempts', p_attempt::text, null, null, jsonb_build_object('reason', p_reason));
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ Résultats et sélection
create function public.compute_results(p_activity uuid) returns int language plpgsql security definer
set search_path = public, app as $$
declare v_a public.activities; v_ed public.editions; n int;
begin
  perform app.need('admin', 'super_admin');
  select * into v_a from public.activities where id = p_activity;
  if not found then raise exception 'mt:not_found'; end if;
  if v_a.status = 'results_published' then raise exception 'mt:activity_closed'; end if;
  select * into v_ed from public.editions where id = v_a.edition_id;
  perform app.auto_submit_expired();
  with member_avg as (                           -- note finale d'une personne : moyenne de ses tentatives terminées (D-25)
    select tm.team_id, b.score, b.dur
    from public.team_members tm
    left join lateral (select avg(x.score)::numeric as score, avg(x.duration_seconds)::numeric as dur from public.attempts x
        where x.activity_id = p_activity and x.user_id = tm.user_id and x.status in ('submitted', 'auto_submitted')) b on true
    where tm.edition_id = v_a.edition_id),
  per_team as (                                  -- moyenne sur la taille d'équipe : un absent compte 0, durée maximale
    select team_id, sum(coalesce(score, 0)) / v_ed.team_size as score,
           round(sum(coalesce(dur, v_a.max_duration_minutes * 60)))::int as dur
    from member_avg group by team_id),
  ranked as (select team_id, round(score, 2) as score, dur, rank() over (order by round(score, 2) desc, dur asc) as rk from per_team)
  insert into public.team_results (activity_id, team_id, score, total_duration_seconds, rank)
  select p_activity, team_id, score, dur, rk from ranked
  on conflict (activity_id, team_id) do update set score = excluded.score,
    total_duration_seconds = excluded.total_duration_seconds, rank = excluded.rank, computed_at = now();
  get diagnostics n = row_count;
  delete from public.team_results r where r.activity_id = p_activity
    and not exists (select 1 from public.team_members tm where tm.team_id = r.team_id);
  perform app.log('results.compute', 'activities', p_activity::text, null, jsonb_build_object('teams', n));
  return n;
end $$;

create function public.publish_results(p_activity uuid) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_a public.activities;
begin
  perform app.need('admin', 'super_admin');
  select * into v_a from public.activities where id = p_activity for update;
  if not found or v_a.status <> 'published' then raise exception 'mt:invalid_state'; end if;
  perform app.auto_submit_expired();
  if exists (select 1 from public.attempts where activity_id = p_activity and status = 'in_progress') then
    raise exception 'mt:attempts_in_progress'; end if;
  perform public.compute_results(p_activity);
  if not exists (select 1 from public.team_results where activity_id = p_activity) then
    raise exception 'mt:results_not_computed'; end if;
  perform set_config('app.allow_status', '1', true);
  update public.activities set status = 'results_published', results_published_at = now() where id = p_activity;
  perform app.log('results.publish', 'activities', p_activity::text);
  return jsonb_build_object('ok', true);
end $$;

create function public.record_checks(p_team uuid, p_eligibility boolean, p_charter boolean, p_fraud boolean,
                                     p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, app as $$
begin
  perform app.need('registration_manager', 'admin', 'super_admin');
  if not exists (select 1 from public.teams where id = p_team) then raise exception 'mt:not_found'; end if;
  insert into public.team_checks (team_id, eligibility_ok, charter_ok, fraud_ok, note, checked_by)
    values (p_team, coalesce(p_eligibility, false), coalesce(p_charter, false), coalesce(p_fraud, false), nullif(btrim(p_note), ''), auth.uid())
    on conflict (team_id) do update set eligibility_ok = excluded.eligibility_ok, charter_ok = excluded.charter_ok,
      fraud_ok = excluded.fraud_ok, note = excluded.note, checked_by = excluded.checked_by, checked_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Les équipes sont retenues par le classement du test d'entrée seul (D-38). Le comité vérifie uniquement l'éligibilité,
-- la charte et l'absence de fraude : une équipe n'est validée que si les trois vérifications sont faites et réussies,
-- après décision de toutes les équipes mieux classées ; elle ne peut être refusée avec trois vérifications réussies
-- que s'il n'y a plus de place.
create function public.record_selection(p_team uuid, p_decision text) returns jsonb
language plpgsql security definer set search_path = public, app as $$
declare v_ed public.editions; v_act uuid; v_rank int; v_sel int; c public.team_checks; v_ok boolean;
begin
  perform app.need('admin', 'super_admin');
  if p_decision not in ('selected', 'not_selected') then raise exception 'mt:invalid_decision'; end if;
  select * into v_ed from public.editions where is_current;
  select r.activity_id, r.rank into v_act, v_rank from public.team_results r where r.team_id = p_team order by r.computed_at desc limit 1;
  if v_act is null then raise exception 'mt:results_not_computed'; end if;
  select * into c from public.team_checks where team_id = p_team;
  if not found then raise exception 'mt:checks_required'; end if;
  v_ok := c.eligibility_ok and c.charter_ok and c.fraud_ok;
  select count(*) into v_sel from public.selection_decisions where decision = 'selected' and activity_id = v_act and team_id <> p_team;
  if p_decision = 'selected' then
    if not v_ok then raise exception 'mt:checks_required'; end if;
    if v_sel >= v_ed.selection_size then raise exception 'mt:selection_full'; end if;
    if exists (select 1 from public.team_results r2 where r2.activity_id = v_act and r2.rank < v_rank
               and not exists (select 1 from public.selection_decisions d where d.team_id = r2.team_id)) then
      raise exception 'mt:rank_order'; end if;
  elsif v_ok and v_sel < v_ed.selection_size then
    raise exception 'mt:must_select';
  end if;
  insert into public.selection_decisions (team_id, activity_id, decision, decided_by) values (p_team, v_act, p_decision, auth.uid())
    on conflict (team_id) do update set decision = excluded.decision, activity_id = excluded.activity_id,
      decided_by = excluded.decided_by, decided_at = now();
  return jsonb_build_object('ok', true);
end $$;

-- Ce que voit un participant après publication : sa note, la note d'équipe et le rang de l'équipe.
-- Jamais les notes individuelles de ses coéquipiers.
create function public.my_results() returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
declare v_a public.activities; v_tid uuid := app.my_team_id(); r public.team_results; v_d public.selection_decisions;
        v_score numeric; v_n int; v_max int;
begin
  if auth.uid() is null then raise exception 'mt:forbidden'; end if;
  select a.* into v_a from public.activities a join public.editions e on e.id = a.edition_id
    where e.is_current and a.status = 'results_published' order by a.results_published_at desc limit 1;
  if not found then return jsonb_build_object('published', false); end if;
  select avg(score)::numeric, count(*) into v_score, v_n from public.attempts
    where activity_id = v_a.id and user_id = auth.uid() and status in ('submitted', 'auto_submitted');
  select coalesce(sum(aq.points), 0) into v_max from public.attempt_questions aq
    where aq.attempt_id = (select id from public.attempts where activity_id = v_a.id and user_id = auth.uid()
                           and status in ('submitted', 'auto_submitted') order by attempt_no desc limit 1);
  select * into r from public.team_results where activity_id = v_a.id and team_id = v_tid;
  select * into v_d from public.selection_decisions where team_id = v_tid;
  return jsonb_build_object('published', true, 'activity', v_a.title,
    'my_score', round(coalesce(v_score, 0), 2), 'my_max', v_max, 'took_test', v_n > 0,
    'team_name', (select name from public.teams where id = v_tid),
    'team_score', r.score, 'team_rank', r.rank,
    'team_count', (select count(*) from public.team_results where activity_id = v_a.id),
    'decision', v_d.decision);
end $$;

-- ================================================================ Banque de questions
create function public.save_question(p jsonb) returns uuid language plpgsql security definer
set search_path = public, app as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_q public.questions; v_choices jsonb := p -> 'choices';
        v_n int; v_correct int := (p ->> 'correct')::int; v_level int := (p ->> 'level')::int; i int; v_cid uuid; v_key uuid;
begin
  perform app.need('activity_manager', 'super_admin');
  v_n := coalesce(jsonb_array_length(v_choices), 0);
  if v_n < 2 or v_n > 6 or v_correct is null or v_correct < 0 or v_correct >= v_n then raise exception 'mt:invalid_choices'; end if;
  if exists (select 1 from jsonb_array_elements_text(v_choices) e where btrim(e) = '') then raise exception 'mt:invalid_choices'; end if;
  if v_id is null then
    insert into public.questions (statement, category, level, points, status, author_id, author_label)
    values (btrim(p ->> 'statement'), p ->> 'category', v_level, v_level,
            case when coalesce((p ->> 'submit')::boolean, false) then 'to_review' else 'draft' end,
            auth.uid(), app.name_of(auth.uid()))
    returning id into v_id;
  else
    select * into v_q from public.questions where id = v_id for update;
    if not found or v_q.status = 'archived' then raise exception 'mt:not_found'; end if;
    if exists (select 1 from public.attempt_questions where question_id = v_id) then raise exception 'mt:question_in_use'; end if;
    update public.questions set statement = btrim(p ->> 'statement'), category = p ->> 'category', level = v_level, points = v_level,
      status = case when coalesce((p ->> 'submit')::boolean, false) then 'to_review' else 'draft' end,
      reviewer_id = null, reviewer_label = null, reviewed_at = null, review_note = null where id = v_id;
    delete from public.question_keys where question_id = v_id;
    delete from public.question_choices where question_id = v_id;
  end if;
  for i in 0..v_n - 1 loop
    insert into public.question_choices (question_id, position, label) values (v_id, i + 1, btrim(v_choices ->> i))
      returning id into v_cid;
    if i = v_correct then v_key := v_cid; end if;
  end loop;
  insert into public.question_keys (question_id, choice_id) values (v_id, v_key);
  return v_id;
end $$;

create function public.get_question(p_id uuid) returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
declare q public.questions;
begin
  perform app.need('activity_manager', 'admin', 'super_admin');
  select * into q from public.questions where id = p_id;
  if not found then return null; end if;
  return jsonb_build_object('id', q.id, 'statement', q.statement, 'category', q.category, 'level', q.level, 'points', q.points,
    'status', q.status, 'author', q.author_label, 'reviewer', q.reviewer_label, 'review_note', q.review_note,
    'choices', (select jsonb_agg(c.label order by c.position) from public.question_choices c where c.question_id = q.id),
    'correct', case when app.has_role('activity_manager', 'super_admin') then
      (select c.position - 1 from public.question_keys k join public.question_choices c on c.id = k.choice_id where k.question_id = q.id) end);
end $$;

create function public.review_question(p_id uuid, p_approve boolean, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public, app as $$
declare q public.questions; v_label text := app.name_of(auth.uid());
begin
  perform app.need('activity_manager', 'super_admin');
  select * into q from public.questions where id = p_id for update;
  if not found or q.status <> 'to_review' then raise exception 'mt:invalid_state'; end if;
  if q.author_id = auth.uid() or lower(btrim(v_label)) = lower(btrim(q.author_label)) then raise exception 'mt:same_reviewer'; end if;
  if p_approve then
    if not exists (select 1 from public.question_keys where question_id = p_id) then raise exception 'mt:invalid_choices'; end if;
    update public.questions set status = 'approved', reviewer_id = auth.uid(), reviewer_label = v_label, reviewed_at = now(), review_note = null where id = p_id;
  else
    update public.questions set status = 'draft', review_note = nullif(btrim(p_note), ''), reviewer_id = null, reviewer_label = null where id = p_id;
  end if;
  perform app.log('question.review', 'questions', p_id::text, null, jsonb_build_object('approved', p_approve));
  return jsonb_build_object('ok', true);
end $$;

-- Import : refuse tout fichier dont l'auteur et le relecteur sont la même personne.
-- Chaque élément : {statement, category, level, choices[], correct, author, reviewer}.
create function public.import_questions(p_items jsonb) returns int language plpgsql security definer
set search_path = public, app as $$
declare e jsonb; i int := 0; v_id uuid; v_cat text; v_cid uuid; v_key uuid; j int; v_n int;
begin
  perform app.need('activity_manager', 'super_admin');
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'mt:import_invalid:0:empty'; end if;
  for e in select * from jsonb_array_elements(p_items) loop
    i := i + 1;
    if coalesce(btrim(e ->> 'author'), '') = '' or coalesce(btrim(e ->> 'reviewer'), '') = '' then
      raise exception 'mt:import_invalid:%:author_or_reviewer_missing', i; end if;
    if lower(btrim(e ->> 'author')) = lower(btrim(e ->> 'reviewer')) then
      raise exception 'mt:import_invalid:%:same_author_reviewer', i; end if;
    v_cat := case lower(btrim(e ->> 'category')) when 'logic' then 'logic' when 'logique' then 'logic'
      when 'digital' then 'digital' when 'culture numérique' then 'digital'
      when 'general' then 'general' when 'culture générale' then 'general' end;
    v_n := coalesce(jsonb_array_length(e -> 'choices'), 0);
    if v_cat is null or (e ->> 'level')::int not in (1, 2, 3) or v_n < 2 or v_n > 6
       or (e ->> 'correct')::int < 0 or (e ->> 'correct')::int >= v_n then
      raise exception 'mt:import_invalid:%:format', i; end if;
    insert into public.questions (statement, category, level, points, status, author_label, reviewer_label, reviewed_at)
      values (btrim(e ->> 'statement'), v_cat, (e ->> 'level')::int, (e ->> 'level')::int, 'approved',
              btrim(e ->> 'author'), btrim(e ->> 'reviewer'), now())
      returning id into v_id;
    for j in 0..v_n - 1 loop
      insert into public.question_choices (question_id, position, label) values (v_id, j + 1, btrim(e -> 'choices' ->> j))
        returning id into v_cid;
      if j = (e ->> 'correct')::int then v_key := v_cid; end if;
    end loop;
    insert into public.question_keys (question_id, choice_id) values (v_id, v_key);   -- clés dans la table des clés
  end loop;
  perform app.log('questions.import', 'questions', null, null, jsonb_build_object('count', i));
  return i;
end $$;

-- ================================================================ Activités
create function public.save_activity(p jsonb) returns uuid language plpgsql security definer
set search_path = public, app as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_ed uuid; v_a public.activities;
begin
  perform app.need('activity_manager', 'admin', 'super_admin');
  if coalesce((p ->> 'max_duration_minutes')::int, 60) not between 1 and 120 then raise exception 'mt:invalid_duration'; end if;
  select id into v_ed from public.editions where is_current;
  if v_id is null then
    insert into public.activities (edition_id, title, opens_at, closes_at, max_duration_minutes, max_attempts, easy_count, medium_count, hard_count)
    values (v_ed, btrim(p ->> 'title'), nullif(p ->> 'opens_at', '')::timestamptz, nullif(p ->> 'closes_at', '')::timestamptz,
            coalesce((p ->> 'max_duration_minutes')::int, 60), coalesce((p ->> 'max_attempts')::int, 1),
            coalesce((p ->> 'easy_count')::int, 0), coalesce((p ->> 'medium_count')::int, 0), coalesce((p ->> 'hard_count')::int, 0))
    returning id into v_id;
  else
    select * into v_a from public.activities where id = v_id for update;
    if not found then raise exception 'mt:not_found'; end if;
    if v_a.status <> 'draft' and v_a.opens_at is not null and now() >= v_a.opens_at then raise exception 'mt:settings_locked'; end if;
    update public.activities set title = btrim(p ->> 'title'), opens_at = nullif(p ->> 'opens_at', '')::timestamptz,
      closes_at = nullif(p ->> 'closes_at', '')::timestamptz, max_duration_minutes = coalesce((p ->> 'max_duration_minutes')::int, 60),
      max_attempts = coalesce((p ->> 'max_attempts')::int, 1), easy_count = coalesce((p ->> 'easy_count')::int, 0),
      medium_count = coalesce((p ->> 'medium_count')::int, 0), hard_count = coalesce((p ->> 'hard_count')::int, 0) where id = v_id;
  end if;
  if nullif(p ->> 'main_start', '') is not null then
    insert into public.activity_slots (activity_id, kind, starts_at, ends_at)
      values (v_id, 'main', (p ->> 'main_start')::timestamptz, (p ->> 'main_end')::timestamptz)
      on conflict (activity_id, kind) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at;
  end if;
  if nullif(p ->> 'makeup_start', '') is not null then
    insert into public.activity_slots (activity_id, kind, starts_at, ends_at)
      values (v_id, 'makeup', (p ->> 'makeup_start')::timestamptz, (p ->> 'makeup_end')::timestamptz)
      on conflict (activity_id, kind) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at;
  end if;
  return v_id;
end $$;

create function public.list_activities() returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
begin
  perform app.need('activity_manager', 'registration_manager', 'auditor', 'admin', 'super_admin');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'status', a.status, 'opens_at', a.opens_at,
      'closes_at', a.closes_at, 'max_duration_minutes', a.max_duration_minutes, 'max_attempts', a.max_attempts,
      'easy_count', a.easy_count, 'medium_count', a.medium_count, 'hard_count', a.hard_count,
      'locked', a.status <> 'draft' and a.opens_at is not null and now() >= a.opens_at,
      'main', (select jsonb_build_object('starts_at', s.starts_at, 'ends_at', s.ends_at) from public.activity_slots s where s.activity_id = a.id and s.kind = 'main'),
      'makeup', (select jsonb_build_object('starts_at', s.starts_at, 'ends_at', s.ends_at) from public.activity_slots s where s.activity_id = a.id and s.kind = 'makeup'))
      order by a.created_at desc), '[]'::jsonb) from public.activities a);
end $$;

create function public.publish_activity(p_id uuid) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare a public.activities;
begin
  perform app.need('activity_manager', 'admin', 'super_admin');
  select * into a from public.activities where id = p_id for update;
  if not found or a.status <> 'draft' then raise exception 'mt:invalid_state'; end if;
  if a.opens_at is null or a.closes_at is null or not exists (select 1 from public.activity_slots where activity_id = p_id and kind = 'main') then
    raise exception 'mt:activity_incomplete'; end if;
  if a.easy_count + a.medium_count + a.hard_count = 0 then raise exception 'mt:activity_incomplete'; end if;
  -- Banque assez grande : au moins trois fois le nombre de questions tirées, pour chaque niveau.
  if (a.easy_count > 0 and (select count(*) from public.questions where status = 'approved' and level = 1) < 3 * a.easy_count)
     or (a.medium_count > 0 and (select count(*) from public.questions where status = 'approved' and level = 2) < 3 * a.medium_count)
     or (a.hard_count > 0 and (select count(*) from public.questions where status = 'approved' and level = 3) < 3 * a.hard_count) then
    raise exception 'mt:bank_too_small'; end if;
  perform set_config('app.allow_status', '1', true);
  update public.activities set status = 'published' where id = p_id;
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ Documents
create function public.my_documents() returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
declare v_prof public.profiles;
begin
  if auth.uid() is null then raise exception 'mt:forbidden'; end if;
  select * into v_prof from public.profiles where id = auth.uid();
  return jsonb_build_object('eligible', app.is_selected(auth.uid()), 'is_minor', v_prof.is_minor,
    'items', (select jsonb_agg(jsonb_build_object('kind', k.kind, 'required', k.required, 'status', d.status, 'refusal_reason', d.refusal_reason))
      from (values ('school_proof', true), ('parental_authorization', v_prof.is_minor), ('id_or_cmu', false)) as k(kind, required)
      left join public.documents d on d.user_id = auth.uid() and d.kind = k.kind
      where k.required or k.kind = 'id_or_cmu'));
end $$;

create function public.register_document(p_kind text, p_path text) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_uid uuid := auth.uid(); v_prof public.profiles; v_ed public.editions; v_old text;
begin
  if v_uid is null then raise exception 'mt:forbidden'; end if;
  if not app.is_selected(v_uid) then raise exception 'mt:not_selected'; end if;
  if p_kind not in ('school_proof', 'parental_authorization', 'id_or_cmu') then raise exception 'mt:invalid_kind'; end if;
  select * into v_prof from public.profiles where id = v_uid;
  if p_kind = 'parental_authorization' and not v_prof.is_minor then raise exception 'mt:not_required'; end if;
  -- Noms de fichiers générés par la plateforme : <uid>/<uuid>.<ext>, jamais le nom d'origine.
  if p_path !~ ('^' || v_uid::text || '/[0-9a-f-]{36}\.(pdf|jpg|jpeg|png)$') then raise exception 'mt:invalid_path'; end if;
  if not exists (select 1 from storage.objects where bucket_id = 'documents' and name = p_path) then raise exception 'mt:file_missing'; end if;
  if exists (select 1 from public.documents where user_id = v_uid and kind = p_kind and status = 'validated') then
    raise exception 'mt:already_validated'; end if;
  select * into v_ed from public.editions where is_current;
  select storage_path into v_old from public.documents where user_id = v_uid and kind = p_kind;
  insert into public.documents (user_id, team_id, kind, storage_path, delete_after)
    values (v_uid, app.my_team_id(), p_kind, p_path, coalesce(v_ed.ends_on, current_date) + make_interval(months => v_ed.document_retention_months))
    on conflict (user_id, kind) do update set storage_path = excluded.storage_path, status = 'uploaded',
      refusal_reason = null, uploaded_at = now(), reviewed_by = null, reviewed_at = null, delete_after = excluded.delete_after;
  perform app.log('document.upload', 'documents', null, null, jsonb_build_object('kind', p_kind));
  return jsonb_build_object('ok', true, 'replaced_path', v_old);
end $$;

-- Ouvrir un document : ticket de 5 minutes, accès inscrit dans le journal d'audit.
create function public.open_document(p_doc uuid) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare d public.documents;
begin
  perform app.need('registration_manager', 'admin', 'super_admin');
  select * into d from public.documents where id = p_doc;
  if not found then raise exception 'mt:not_found'; end if;
  insert into public.document_access_grants (document_id, storage_path, admin_id, expires_at)
    values (d.id, d.storage_path, auth.uid(), now() + interval '5 minutes');
  perform app.log('document.open', 'documents', d.id::text, null, jsonb_build_object('kind', d.kind, 'owner', d.user_id));
  return jsonb_build_object('path', d.storage_path, 'expires_in', 300);
end $$;

create function public.review_document(p_doc uuid, p_status text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public, app as $$
declare d public.documents;
begin
  perform app.need('registration_manager', 'admin', 'super_admin');
  if p_status not in ('validated', 'refused') then raise exception 'mt:invalid_status'; end if;
  if p_status = 'refused' and char_length(btrim(coalesce(p_reason, ''))) < 3 then raise exception 'mt:reason_required'; end if;
  update public.documents set status = p_status, refusal_reason = case when p_status = 'refused' then btrim(p_reason) end,
    reviewed_by = auth.uid(), reviewed_at = now() where id = p_doc returning * into d;
  if not found then raise exception 'mt:not_found'; end if;
  insert into public.notifications (user_id, kind, body) values (d.user_id, 'document.' || p_status,
    case when p_status = 'validated' then 'Un de vos documents a été validé.'
         else 'Un de vos documents a été refusé : ' || btrim(p_reason) || '. Vous pouvez en envoyer un nouveau.' end);
  perform app.log('document.' || p_status, 'documents', p_doc::text, null, jsonb_build_object('kind', d.kind));
  return jsonb_build_object('ok', true);
end $$;

create function public.team_documents(p_team uuid) returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
begin
  perform app.need('registration_manager', 'admin', 'super_admin');
  return (select coalesce(jsonb_agg(jsonb_build_object('doc_id', d.id, 'user_id', d.user_id, 'person', app.name_of(d.user_id),
      'kind', d.kind, 'status', d.status, 'uploaded_at', d.uploaded_at) order by d.uploaded_at), '[]'::jsonb)
    from public.documents d where d.user_id in (select user_id from public.team_members where team_id = p_team));
end $$;

create function public.due_documents() returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
begin
  perform app.need('admin', 'super_admin');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'path', storage_path)), '[]'::jsonb)
          from public.documents where delete_after <= current_date);
end $$;

create function public.confirm_document_purge(p_ids uuid[]) returns int language plpgsql security definer
set search_path = public, app as $$
declare n int;
begin
  perform app.need('admin', 'super_admin');
  delete from public.documents where id = any (p_ids) and delete_after <= current_date;
  get diagnostics n = row_count;
  perform app.log('document.purge', 'documents', null, null, jsonb_build_object('count', n));
  return n;
end $$;

-- ================================================================ Caravane (délégués)
create function public.delegate_dashboard() returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
declare v_inst uuid := app.my_institution(); v_alloc int; v_dist int;
        v_ref text := 'd-' || substr(replace(auth.uid()::text, '-', ''), 1, 8);   -- code QR du délégué
begin
  perform app.need('delegate');
  if v_inst is null then raise exception 'mt:no_institution'; end if;
  select coalesce(sum(quantity) filter (where kind = 'allocated'), 0), coalesce(sum(quantity) filter (where kind = 'distributed'), 0)
    into v_alloc, v_dist from public.flyer_movements where institution_id = v_inst;
  -- Totaux seulement : aucun nom, aucune note.
  return jsonb_build_object('institution', (select name from public.institutions where id = v_inst),
    'registered', (select count(*) from public.profiles where institution_id = v_inst and completed_at is not null),
    'ref', v_ref, 'via_qr', (select count(*) from public.profiles where referral = v_ref and completed_at is not null),
    'allocated', v_alloc, 'distributed', v_dist, 'left', v_alloc - v_dist,
    'actions', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'date', action_date, 'place', place, 'reached', students_reached)
                order by action_date desc, created_at desc), '[]'::jsonb) from public.caravan_actions where institution_id = v_inst));
end $$;

create function public.add_caravan_action(p_date date, p_place text, p_reached int) returns jsonb
language plpgsql security definer set search_path = public, app as $$
begin
  perform app.need('delegate');
  if p_date is null or p_date > current_date + 1 or p_date < current_date - 365 then raise exception 'mt:invalid_date'; end if;
  insert into public.caravan_actions (institution_id, delegate_id, action_date, place, students_reached)
    values (app.my_institution(), auth.uid(), p_date, btrim(p_place), p_reached);
  return jsonb_build_object('ok', true);
end $$;

create function public.declare_flyers(p_qty int) returns jsonb language plpgsql security definer
set search_path = public, app as $$
declare v_inst uuid := app.my_institution(); v_left int;
begin
  perform app.need('delegate');
  select coalesce(sum(case kind when 'allocated' then quantity else -quantity end), 0) into v_left
    from public.flyer_movements where institution_id = v_inst;
  if p_qty is null or p_qty <= 0 then raise exception 'mt:invalid_quantity'; end if;
  if p_qty > v_left then raise exception 'mt:not_enough_flyers'; end if;
  insert into public.flyer_movements (institution_id, kind, quantity, declared_by) values (v_inst, 'distributed', p_qty, auth.uid());
  return jsonb_build_object('ok', true);
end $$;

create function public.allocate_flyers(p_institution uuid, p_qty int) returns jsonb language plpgsql
security definer set search_path = public, app as $$
begin
  perform app.need('admin', 'super_admin');
  if p_qty is null or p_qty <= 0 then raise exception 'mt:invalid_quantity'; end if;
  insert into public.flyer_movements (institution_id, kind, quantity, declared_by) values (p_institution, 'allocated', p_qty, auth.uid());
  perform app.log('flyers.allocate', 'institutions', p_institution::text, null, jsonb_build_object('qty', p_qty));
  return jsonb_build_object('ok', true);
end $$;

-- ================================================================ Administration
create function public.admin_dashboard() returns jsonb language plpgsql stable security definer
set search_path = public, app as $$
declare v_ed public.editions; v_act uuid;
begin
  perform app.need('registration_manager', 'activity_manager', 'auditor', 'admin', 'super_admin');
  select * into v_ed from public.editions where is_current;
  select a.id into v_act from public.activities a where a.edition_id = v_ed.id and a.status <> 'draft' order by a.created_at desc limit 1;
  return jsonb_build_object(
    'registered', (select count(*) from public.profiles where completed_at is not null),
    'complete_teams', (select count(*) from public.teams t where t.edition_id = v_ed.id
                        and (select count(*) from public.team_members m where m.team_id = t.id) = v_ed.team_size),
    'docs_to_check', (select count(*) from public.documents where status = 'uploaded' and kind <> 'id_or_cmu'),
    'makeups_to_handle', case when v_act is null then 0 else
      (select count(*) from jsonb_array_elements(case when app.has_role('registration_manager', 'admin', 'super_admin')
        then public.makeup_candidates(v_act) else '[]'::jsonb end) e where not (e ->> 'granted')::boolean) end,
    'teams_to_validate', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'status', app.team_state(t.id),
        'members', (select count(*) from public.team_members m where m.team_id = t.id),
        'girls', (select count(*) from public.team_members m where m.team_id = t.id and m.gender = 'F'),
        'boys', (select count(*) from public.team_members m where m.team_id = t.id and m.gender = 'M')) order by t.created_at), '[]'::jsonb)
      from public.teams t where t.edition_id = v_ed.id and app.team_state(t.id) in ('complete', 'submitted')
        and not exists (select 1 from public.selection_decisions d where d.team_id = t.id)));
end $$;

create function public.set_user_role(p_user uuid, p_role public.app_role, p_institution uuid default null) returns jsonb
language plpgsql security definer set search_path = public, app as $$
begin
  perform app.need('super_admin');
  if p_role = 'delegate' and p_institution is null then raise exception 'mt:institution_required'; end if;
  if p_user = auth.uid() and p_role <> 'super_admin'
     and (select count(*) from public.user_roles where role = 'super_admin') <= 1 then raise exception 'mt:last_super_admin'; end if;
  update public.user_roles set role = p_role, institution_id = case when p_role = 'delegate' then p_institution end, updated_at = now()
    where user_id = p_user;
  if not found then raise exception 'mt:not_found'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- Calendrier public (page d'accueil) : aucune donnée personnelle.
create function public.public_calendar() returns jsonb language sql stable security definer
set search_path = public, app as $$
  select jsonb_build_object(
    'edition', e.name, 'registration_opens_at', e.registration_opens_at, 'registration_closes_at', e.registration_closes_at,
    'test', (select jsonb_build_object('title', a.title, 'duration_minutes', a.max_duration_minutes,
        'starts_at', (select starts_at from public.activity_slots s where s.activity_id = a.id and s.kind = 'main'),
        'ends_at', (select ends_at from public.activity_slots s where s.activity_id = a.id and s.kind = 'main'),
        'makeup_starts_at', (select starts_at from public.activity_slots s where s.activity_id = a.id and s.kind = 'makeup'),
        'results_published', a.status = 'results_published')
      from public.activities a where a.edition_id = e.id and a.status in ('published', 'results_published') order by a.created_at desc limit 1))
  from public.editions e where e.is_current $$;

-- ================================================================ Droits d'exécution
-- Rien n'est exécutable par défaut : seules les personnes connectées appellent les fonctions
-- publiques, et le calendrier public est le seul appel ouvert aux visiteurs.
do $$
declare r record;
begin
  for r in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace loop
    execute format('revoke all on function %s from public, anon', r.sig);
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end $$;
grant execute on function public.public_calendar() to anon;
