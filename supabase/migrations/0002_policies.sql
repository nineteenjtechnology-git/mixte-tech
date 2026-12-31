-- Mixte-Tech : droits et règles d'accès par ligne (RLS).
-- Tout est refusé par défaut. Les écritures sensibles passent par les fonctions de 0003.

alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from anon, authenticated;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- RLS activée sur toutes les tables, sans exception.
do $$
declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;

-- Lectures accordées aux personnes connectées ; chaque table filtre ensuite avec ses règles.
grant select on
  public.editions, public.institutions, public.localities, public.lookups, public.charter_versions,
  public.charter_acceptances, public.profiles, public.user_roles, public.teams, public.team_codes,
  public.team_members, public.team_code_attempts, public.questions, public.question_choices,
  public.question_keys, public.activities, public.activity_slots, public.makeup_authorizations,
  public.attempts, public.attempt_questions, public.attempt_answers, public.attempt_events,
  public.team_results, public.team_checks, public.selection_decisions, public.documents, public.announcements,
  public.notifications, public.caravan_actions, public.flyer_movements, public.audit_log
  to authenticated;
grant select on public.announcements to anon;

-- Écritures directes : profil (colonnes limitées), notifications (lu), contenus éditoriaux, référentiels.
grant update (last_name, first_names, phone, gender, institution_id, field_of_study, level, locality_id, is_minor, source, referral)
  on public.profiles to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert on public.charter_acceptances to authenticated;
grant insert, update, delete on
  public.announcements, public.editions, public.institutions, public.localities, public.lookups,
  public.charter_versions to authenticated;

-- ---------------------------------------------------------------- Référentiels
create policy editions_read on public.editions for select to authenticated using (true);
create policy editions_write on public.editions for all to authenticated
  using (app.has_role('admin', 'super_admin')) with check (app.has_role('admin', 'super_admin'));
create policy institutions_read on public.institutions for select to authenticated using (true);
create policy institutions_write on public.institutions for all to authenticated
  using (app.has_role('admin', 'super_admin')) with check (app.has_role('admin', 'super_admin'));
create policy localities_read on public.localities for select to authenticated using (true);
create policy localities_write on public.localities for all to authenticated
  using (app.has_role('admin', 'super_admin')) with check (app.has_role('admin', 'super_admin'));
create policy lookups_read on public.lookups for select to authenticated using (true);
create policy lookups_write on public.lookups for all to authenticated
  using (app.has_role('admin', 'super_admin')) with check (app.has_role('admin', 'super_admin'));
create policy charter_read on public.charter_versions for select to authenticated using (true);
create policy charter_write on public.charter_versions for all to authenticated
  using (app.has_role('content_manager', 'admin', 'super_admin'))
  with check (app.has_role('content_manager', 'admin', 'super_admin'));

-- ---------------------------------------------------------------- Personnes
create policy acceptances_read on public.charter_acceptances for select to authenticated
  using (user_id = auth.uid() or app.has_role('registration_manager', 'admin', 'super_admin'));
create policy acceptances_insert on public.charter_acceptances for insert to authenticated
  with check (user_id = auth.uid()
    and exists (select 1 from public.charter_versions c where c.id = charter_version_id and c.is_current)
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.completed_at is not null));
create policy profiles_self_read on public.profiles for select to authenticated using (id = auth.uid());
create policy profiles_staff_read on public.profiles for select to authenticated
  using (app.has_role('registration_manager', 'admin', 'super_admin'));
create policy profiles_self_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
create policy profiles_staff_update on public.profiles for update to authenticated
  using (app.has_role('registration_manager', 'admin', 'super_admin'))
  with check (app.has_role('registration_manager', 'admin', 'super_admin'));
create policy roles_read on public.user_roles for select to authenticated
  using (user_id = auth.uid() or app.has_role('admin', 'super_admin'));

-- ---------------------------------------------------------------- Équipes
create policy teams_read on public.teams for select to authenticated
  using (id = app.my_team_id() or app.has_role('registration_manager', 'admin', 'super_admin', 'auditor'));
create policy team_codes_read on public.team_codes for select to authenticated
  using (app.is_captain(team_id) or app.has_role('admin', 'super_admin'));
create policy team_members_read on public.team_members for select to authenticated
  using (team_id = app.my_team_id() or app.has_role('registration_manager', 'admin', 'super_admin', 'auditor'));
create policy team_attempts_read on public.team_code_attempts for select to authenticated
  using (app.has_role('admin', 'super_admin'));

-- ---------------------------------------------------------------- Questions (aucun accès participant)
create policy questions_read on public.questions for select to authenticated
  using (app.has_role('activity_manager', 'admin', 'super_admin'));
create policy choices_read on public.question_choices for select to authenticated
  using (app.has_role('activity_manager', 'admin', 'super_admin'));
create policy keys_read on public.question_keys for select to authenticated
  using (app.has_role('activity_manager', 'super_admin'));

-- ---------------------------------------------------------------- Activités, tentatives, résultats
create policy activities_read on public.activities for select to authenticated
  using (status in ('published', 'results_published')
    or app.has_role('activity_manager', 'registration_manager', 'content_manager', 'auditor', 'admin', 'super_admin'));
create policy slots_read on public.activity_slots for select to authenticated
  using (exists (select 1 from public.activities a where a.id = activity_id));
create policy makeups_read on public.makeup_authorizations for select to authenticated
  using (user_id = auth.uid() or app.has_role('registration_manager', 'auditor', 'admin', 'super_admin'));
create policy attempts_read on public.attempts for select to authenticated
  using (app.has_role('admin', 'super_admin'));
create policy attempt_questions_read on public.attempt_questions for select to authenticated
  using (app.has_role('admin', 'super_admin'));
create policy attempt_answers_read on public.attempt_answers for select to authenticated
  using (app.has_role('admin', 'super_admin'));
create policy attempt_events_read on public.attempt_events for select to authenticated
  using (app.has_role('admin', 'super_admin'));
create policy results_read on public.team_results for select to authenticated
  using (app.has_role('registration_manager', 'activity_manager', 'auditor', 'admin', 'super_admin'));
create policy checks_read on public.team_checks for select to authenticated
  using (app.has_role('registration_manager', 'auditor', 'admin', 'super_admin'));
create policy decisions_read on public.selection_decisions for select to authenticated
  using (app.has_role('registration_manager', 'auditor', 'admin', 'super_admin'));

-- ---------------------------------------------------------------- Documents, annonces, caravane, journal
create policy documents_read on public.documents for select to authenticated
  using (user_id = auth.uid() or app.has_role('registration_manager', 'admin', 'super_admin'));
-- document_access_grants : aucune règle, aucun droit (lu seulement par la politique de stockage).

create policy announcements_public on public.announcements for select to anon, authenticated
  using (audience = 'public' and published_at is not null and published_at <= now());
create policy announcements_members on public.announcements for select to authenticated
  using (published_at is not null and published_at <= now()
    and (audience = 'participants' or (audience = 'delegates' and app.has_role('delegate'))));
create policy announcements_staff_read on public.announcements for select to authenticated
  using (app.has_role('content_manager', 'registration_manager', 'auditor', 'admin', 'super_admin'));
create policy announcements_write on public.announcements for all to authenticated
  using (app.has_role('content_manager', 'admin', 'super_admin'))
  with check (app.has_role('content_manager', 'admin', 'super_admin'));

create policy notifications_own_read on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_own_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy caravan_read on public.caravan_actions for select to authenticated
  using ((app.has_role('delegate') and institution_id = app.my_institution())
         or app.has_role('admin', 'super_admin', 'auditor'));
create policy flyers_read on public.flyer_movements for select to authenticated
  using ((app.has_role('delegate') and institution_id = app.my_institution())
         or app.has_role('admin', 'super_admin', 'auditor'));
create policy audit_read on public.audit_log for select to authenticated
  using (app.has_role('admin', 'super_admin', 'auditor'));

-- ---------------------------------------------------------------- Vues (les droits de l'appelant s'appliquent)
create view public.admin_registrations with (security_invoker = true) as
select p.id, p.last_name, p.first_names, p.email, p.phone, p.gender, p.is_minor, p.referral,
       p.completed_at, p.created_at, i.name as institution, l.name as locality,
       t.id as team_id, t.name as team_name,
       exists (select 1 from public.charter_acceptances a where a.user_id = p.id) as charter_accepted
from public.profiles p
left join public.institutions i on i.id = p.institution_id
left join public.localities l on l.id = p.locality_id
left join public.team_members tm on tm.user_id = p.id
left join public.teams t on t.id = tm.team_id;

create view public.admin_teams with (security_invoker = true) as
select t.id, t.name, app.team_state(t.id) as status, t.locked, t.created_at,
       (select trim(p.last_name || ' ' || p.first_names) from public.profiles p where p.id = t.captain_id) as captain,
       (select count(*) from public.team_members m where m.team_id = t.id) as members,
       (select count(*) from public.team_members m where m.team_id = t.id and m.gender = 'F') as girls,
       (select count(*) from public.team_members m where m.team_id = t.id and m.gender = 'M') as boys,
       d.decision, c.eligibility_ok, c.charter_ok, c.fraud_ok, c.note
from public.teams t
left join public.selection_decisions d on d.team_id = t.id
left join public.team_checks c on c.team_id = t.id;

-- La CNI et la carte CMU n'apparaissent dans aucune liste ni aucun export.
create view public.admin_documents with (security_invoker = true) as
select d.id, d.kind, d.status, d.uploaded_at, d.refusal_reason, d.user_id,
       trim(p.last_name || ' ' || p.first_names) as person, t.name as team_name
from public.documents d
join public.profiles p on p.id = d.user_id
left join public.teams t on t.id = d.team_id
where d.kind <> 'id_or_cmu';

-- Suivi d'avancement pour le Responsable des activités : identifiants anonymes seulement.
create view public.attempt_progress as
select md5(a.id::text) as anon_id, a.activity_id, a.status, a.started_at, a.ends_at,
       (select count(*) from public.attempt_questions q where q.attempt_id = a.id) as total_questions,
       (select count(*) from public.attempt_answers x where x.attempt_id = a.id) as answered
from public.attempts a
where app.has_role('activity_manager', 'admin', 'super_admin');

grant select on public.admin_registrations, public.admin_teams, public.admin_documents,
  public.attempt_progress to authenticated;
