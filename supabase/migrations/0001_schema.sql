-- Mixte-Tech : schéma de base (Supabase, PostgreSQL 15 ou plus).
-- Principe du Plan de sécurité : tout est refusé par défaut, chaque droit est accordé
-- explicitement (voir 0002). La sécurité est dans la base, jamais dans l'interface seule.

create schema if not exists app;
grant usage on schema app to anon, authenticated;

create type public.app_role as enum (
  'participant', 'delegate', 'registration_manager', 'activity_manager',
  'content_manager', 'auditor', 'admin', 'super_admin');
create type public.gender as enum ('F', 'M');

-- ---------------------------------------------------------------- Référentiels
create table public.editions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  is_current boolean not null default false,
  registration_opens_at timestamptz,
  registration_closes_at timestamptz,            -- verrouillage des équipes
  selection_size int not null default 10 check (selection_size > 0),
  -- Paramètres de taille d'équipe (D-49) : 4 membres, dont 2 filles et 2 garçons.
  team_size int not null default 4,
  girls_per_team int not null default 2,
  boys_per_team int not null default 2,
  minor_age_threshold int not null default 18 check (minor_age_threshold between 14 and 21),
  document_retention_months int not null default 6 check (document_retention_months between 1 and 36),
  ends_on date,
  created_at timestamptz not null default now(),
  constraint team_size_matches check (team_size = girls_per_team + boys_per_team and team_size between 2 and 8)
);
create function app.cur_edition_id() returns uuid language plpgsql stable security definer
set search_path = public, app as $$
begin return (select id from public.editions where is_current); end $$;
create unique index editions_single_current on public.editions ((true)) where is_current;

create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  short_name text,
  is_public boolean,                              -- établissement public ou privé (inconnu : null)
  is_distance boolean not null default false,     -- enseignement à distance (UVCI) : seule la résidence compte
  is_partner boolean not null default false,
  is_active boolean not null default true
);
create table public.localities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  is_eligible boolean not null default true
);
create table public.lookups (
  kind text not null check (kind in ('level', 'source')),
  code text not null,
  label text not null,
  position int not null default 0,
  primary key (kind, code)
);

-- ---------------------------------------------------------------- Personnes et rôles
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  last_name text check (char_length(last_name) <= 80),
  first_names text check (char_length(first_names) <= 80),
  phone text check (phone ~ '^\+?[0-9]{8,15}$'),
  gender public.gender,
  institution_id uuid references public.institutions (id),
  field_of_study text check (char_length(field_of_study) <= 80),
  level text,
  locality_id uuid references public.localities (id),
  is_minor boolean not null default false,
  source text,
  referral text check (char_length(referral) <= 24),   -- code QR d'origine (délégué ou université)
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index profiles_institution_idx on public.profiles (institution_id) where completed_at is not null;

-- Le rôle d'une personne ne figure que dans cette table.
create table public.user_roles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.app_role not null default 'participant',
  institution_id uuid references public.institutions (id),
  updated_at timestamptz not null default now()
);

create table public.charter_versions (
  id uuid primary key default gen_random_uuid(),
  version int not null unique,
  title text not null,
  summary jsonb not null,
  body text not null,
  is_current boolean not null default false,
  published_at timestamptz not null default now()
);
create unique index charter_single_current on public.charter_versions ((true)) where is_current;
create table public.charter_acceptances (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  charter_version_id uuid not null references public.charter_versions (id),
  image_rights boolean not null default false,
  accepted_at timestamptz not null default now(),
  unique (user_id, charter_version_id)
);

-- ---------------------------------------------------------------- Équipes
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions (id),
  name text not null check (char_length(name) between 3 and 40),
  captain_id uuid not null references auth.users (id),
  locked boolean not null default false,       -- le cycle de vie (Brouillon, Complète, Soumise) est calculé : voir app.team_state()
  created_at timestamptz not null default now()
);
create unique index teams_name_unique on public.teams (edition_id, lower(name));
-- Le code d'équipe vit dans sa propre table : lisible du capitaine seulement.
create table public.team_codes (
  team_id uuid primary key references public.teams (id) on delete cascade,
  code text not null unique,
  active boolean not null default true,
  regenerated_at timestamptz
);
create table public.team_members (
  team_id uuid not null references public.teams (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  edition_id uuid not null references public.editions (id),
  gender public.gender not null,
  is_captain boolean not null default false,
  joined_at timestamptz not null default now(),
  primary key (team_id, user_id),
  unique (edition_id, user_id)
);
create table public.team_code_attempts (
  id bigserial primary key,
  user_id uuid not null,
  success boolean not null,
  attempted_at timestamptz not null default now()
);
create index team_code_attempts_idx on public.team_code_attempts (user_id, attempted_at desc);

-- ---------------------------------------------------------------- Banque de questions
create table public.questions (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null default app.cur_edition_id() references public.editions (id),
  statement text not null check (char_length(statement) between 5 and 1000),
  category text not null check (category in ('logic', 'digital', 'general')),
  level int not null check (level in (1, 2, 3)),
  points int not null check (points > 0),
  status text not null default 'draft' check (status in ('draft', 'to_review', 'approved', 'archived')),
  author_id uuid references auth.users (id),
  author_label text not null,
  reviewer_id uuid references auth.users (id),
  reviewer_label text,
  review_note text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  -- Le relecteur doit être une autre personne que l'auteur.
  constraint reviewer_not_author check (
    reviewer_label is null or lower(btrim(reviewer_label)) <> lower(btrim(author_label))),
  constraint reviewer_id_not_author check (reviewer_id is null or reviewer_id is distinct from author_id),
  constraint approved_needs_reviewer check (status <> 'approved' or reviewer_label is not null)
);
create index questions_bank_idx on public.questions (status, level);
create table public.question_choices (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  position int not null check (position between 1 and 6),
  label text not null check (char_length(label) between 1 and 300),
  unique (question_id, position),
  unique (id, question_id)
);
-- Clés de réponse : table sans aucun accès pour les participants.
create table public.question_keys (
  question_id uuid primary key references public.questions (id) on delete cascade,
  choice_id uuid not null,
  foreign key (choice_id, question_id) references public.question_choices (id, question_id)
);

-- ---------------------------------------------------------------- Activités et tentatives
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions (id),
  title text not null check (char_length(title) between 3 and 120),
  status text not null default 'draft' check (status in ('draft', 'published', 'results_published')),
  opens_at timestamptz,
  closes_at timestamptz,
  max_duration_minutes int not null default 60 check (max_duration_minutes between 1 and 120),   -- 2 h au maximum
  max_attempts int not null default 1 check (max_attempts between 1 and 3),
  easy_count int not null default 0 check (easy_count >= 0),
  medium_count int not null default 0 check (medium_count >= 0),
  hard_count int not null default 0 check (hard_count >= 0),
  results_published_at timestamptz,
  created_at timestamptz not null default now(),
  constraint activity_window check (opens_at is null or closes_at is null or closes_at > opens_at)
);
create table public.activity_slots (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  kind text not null check (kind in ('main', 'makeup')),
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  unique (activity_id, kind)
);
create table public.makeup_authorizations (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  reason text not null check (char_length(btrim(reason)) >= 5),
  granted_by uuid references auth.users (id),
  granted_at timestamptz not null default now(),
  unique (activity_id, user_id)
);
create table public.attempts (
  id uuid primary key default gen_random_uuid(),
  activity_id uuid not null references public.activities (id),
  user_id uuid not null references auth.users (id),
  slot_kind text not null default 'main' check (slot_kind in ('main', 'makeup')),
  attempt_no int not null default 1,
  started_at timestamptz not null default now(),
  ends_at timestamptz not null,                  -- calculée par le serveur
  submitted_at timestamptz,
  status text not null default 'in_progress'
    check (status in ('in_progress', 'submitted', 'auto_submitted', 'cancelled')),
  score int,
  duration_seconds int,
  cancel_reason text,
  unique (activity_id, user_id, attempt_no)
);
create unique index attempts_one_running on public.attempts (activity_id, user_id) where status = 'in_progress';
create table public.attempt_questions (
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  position int not null,
  question_id uuid not null references public.questions (id),
  points int not null,
  primary key (attempt_id, position),
  unique (attempt_id, question_id)
);
create table public.attempt_answers (
  attempt_id uuid not null,
  question_id uuid not null,
  choice_id uuid not null references public.question_choices (id),
  answered_at timestamptz not null default now(),
  primary key (attempt_id, question_id),
  foreign key (attempt_id, question_id) references public.attempt_questions (attempt_id, question_id) on delete cascade
);
create table public.attempt_events (
  id bigserial primary key,
  attempt_id uuid not null references public.attempts (id) on delete cascade,
  kind text not null check (kind in ('hidden', 'visible', 'copy', 'print', 'offline', 'online')),
  at timestamptz not null default now()
);

-- ---------------------------------------------------------------- Résultats et sélection
create table public.team_results (
  activity_id uuid not null references public.activities (id) on delete cascade,
  team_id uuid not null references public.teams (id) on delete cascade,
  score numeric(8, 2) not null,
  total_duration_seconds int not null,
  rank int not null,
  computed_at timestamptz not null default now(),
  primary key (activity_id, team_id)
);
-- Vérifications du comité (éligibilité, charte, fraude) : saisies par le Responsable des inscriptions ou l'administration.
create table public.team_checks (
  team_id uuid primary key references public.teams (id) on delete cascade,
  eligibility_ok boolean not null,
  charter_ok boolean not null,
  fraud_ok boolean not null,
  note text,
  checked_by uuid references auth.users (id),
  checked_at timestamptz not null default now()
);
-- Décision de l'administration : Validée (retenue) ou Refusée, dans l'ordre du classement du test d'entrée.
create table public.selection_decisions (
  team_id uuid primary key references public.teams (id) on delete cascade,
  activity_id uuid not null references public.activities (id),
  decision text not null check (decision in ('selected', 'not_selected')),
  decided_by uuid references auth.users (id),
  decided_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- Documents (équipes sélectionnées)
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null default app.cur_edition_id() references public.editions (id),
  user_id uuid not null references auth.users (id) on delete cascade,
  team_id uuid references public.teams (id) on delete set null,
  kind text not null check (kind in ('school_proof', 'parental_authorization', 'id_or_cmu')),
  storage_path text not null,
  status text not null default 'uploaded' check (status in ('uploaded', 'validated', 'refused')),
  refusal_reason text,
  uploaded_at timestamptz not null default now(),
  reviewed_by uuid references auth.users (id),
  reviewed_at timestamptz,
  delete_after date,
  unique (user_id, kind)
);
-- Un accès administrateur à un document passe par un ticket court, tracé dans le journal.
create table public.document_access_grants (
  id bigserial primary key,
  document_id uuid references public.documents (id) on delete cascade,
  storage_path text not null,
  admin_id uuid not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- Communication, caravane, journal
create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null default app.cur_edition_id() references public.editions (id),
  title text not null check (char_length(title) between 3 and 120),
  body text not null check (char_length(body) between 3 and 4000),
  audience text not null default 'participants' check (audience in ('public', 'participants', 'delegates')),
  published_at timestamptz,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create table public.caravan_actions (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null default app.cur_edition_id() references public.editions (id),
  institution_id uuid not null references public.institutions (id),
  delegate_id uuid not null references auth.users (id),
  action_date date not null,
  place text not null check (char_length(place) between 2 and 120),
  students_reached int not null check (students_reached >= 0),
  created_at timestamptz not null default now()
);
create table public.flyer_movements (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null default app.cur_edition_id() references public.editions (id),
  institution_id uuid not null references public.institutions (id),
  kind text not null check (kind in ('allocated', 'distributed')),
  quantity int not null check (quantity > 0),
  declared_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);
create table public.audit_log (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_label text,
  actor_role text,
  action text not null,
  entity text,
  entity_id text,
  old_values jsonb,
  new_values jsonb,
  meta jsonb
);
create index audit_log_at_idx on public.audit_log (at desc);

-- ================================================================ Fonctions d'aide (schéma app)
create function app.forbid() returns trigger language plpgsql as $$
begin raise exception 'mt:immutable'; end $$;

-- Journal d'audit en ajout seul : ni modification, ni suppression, ni vidage, pour personne.
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function app.forbid();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function app.forbid();

create function app.my_role() returns public.app_role
language sql stable security definer set search_path = public, app as $$
  select role from public.user_roles where user_id = auth.uid() $$;

-- Double authentification (Plan de sécurité, 4) : tous les rôles administratifs doivent être connectés au niveau aal2
-- (mot de passe puis code de l'application d'authentification). Les participants et les délégués n'y sont pas tenus.
-- Pour le projet de TEST seulement : alter database postgres set app.mfa_optional = 'on';  (jamais en production)
create function app.mfa_ok() returns boolean language sql stable as $$
  select coalesce(current_setting('app.mfa_optional', true), '') = 'on'
      or coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'aal', 'aal1') = 'aal2' $$;

create function app.has_role(variadic r public.app_role[]) returns boolean
language sql stable security definer set search_path = public, app as $$
  select coalesce(app.my_role() = any (r), false) and (app.my_role() in ('participant', 'delegate') or app.mfa_ok()) $$;

create function app.need(variadic r public.app_role[]) returns void
language plpgsql stable security definer set search_path = public, app as $$
begin
  if auth.uid() is null or not app.has_role(variadic r) then raise exception 'mt:forbidden'; end if;
end $$;

create function app.my_team_id() returns uuid
language sql stable security definer set search_path = public, app as $$
  select team_id from public.team_members where user_id = auth.uid() limit 1 $$;

create function app.is_captain(p_team uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from public.teams where id = p_team and captain_id = auth.uid()) $$;

create function app.my_institution() returns uuid
language sql stable security definer set search_path = public, app as $$
  select institution_id from public.user_roles where user_id = auth.uid() $$;

create function app.charter_ok(p_user uuid) returns boolean
language sql stable security definer set search_path = public, app as $$
  select exists (select 1 from public.charter_acceptances a
                 join public.charter_versions c on c.id = a.charter_version_id
                 where a.user_id = p_user and c.is_current) $$;

create function app.reg_open(e public.editions) returns boolean
language sql stable as $$
  select (e.registration_opens_at is null or now() >= e.registration_opens_at)
     and (e.registration_closes_at is null or now() < e.registration_closes_at) $$;

create function app.teams_locked(e public.editions, t public.teams) returns boolean
language sql stable as $$
  select t.locked or (e.registration_closes_at is not null and now() >= e.registration_closes_at) $$;

-- Cycle de vie d'une équipe, calculé : Brouillon (incomplète), Complète (au complet), Soumise (au complet et verrouillée).
-- La validation ou le refus par le comité se lit dans selection_decisions.
create function app.team_state(p_team uuid) returns text language sql stable security definer
set search_path = public, app as $$
  select case when (select count(*) from public.team_members m where m.team_id = t.id) < e.team_size then 'draft'
              when app.teams_locked(e, t) then 'submitted' else 'complete' end
  from public.teams t join public.editions e on e.id = t.edition_id where t.id = p_team $$;

-- Journal d'audit : écrit uniquement par des fonctions ou déclencheurs, jamais par l'application.
create function app.log(p_action text, p_entity text default null, p_entity_id text default null,
                        p_old jsonb default null, p_new jsonb default null, p_meta jsonb default null)
returns void language sql security definer set search_path = public, app as $$
  insert into public.audit_log (actor_id, actor_label, actor_role, action, entity, entity_id, old_values, new_values, meta)
  values (auth.uid(),
          (select coalesce(nullif(trim(coalesce(p.last_name, '') || ' ' || coalesce(p.first_names, '')), ''), p.email)
           from public.profiles p where p.id = auth.uid()),
          (select role::text from public.user_roles where user_id = auth.uid()),
          p_action, p_entity, p_entity_id, p_old, p_new, p_meta) $$;

create function app.audit_trigger() returns trigger language plpgsql security definer
set search_path = public, app as $$
declare j jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  perform app.log(tg_table_name || '.' || lower(tg_op), tg_table_name, coalesce(j ->> 'id', j ->> 'user_id', j ->> 'team_id'),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger audit_roles_upd after update or delete on public.user_roles
  for each row execute function app.audit_trigger();
create trigger audit_roles_ins after insert on public.user_roles
  for each row when (new.role <> 'participant') execute function app.audit_trigger();
create trigger audit_editions after insert or update or delete on public.editions
  for each row execute function app.audit_trigger();
create trigger audit_activities after insert or update or delete on public.activities
  for each row execute function app.audit_trigger();
create trigger audit_slots after insert or update or delete on public.activity_slots
  for each row execute function app.audit_trigger();
create trigger audit_makeups after insert or update or delete on public.makeup_authorizations
  for each row execute function app.audit_trigger();
create trigger audit_checks after insert or update or delete on public.team_checks
  for each row execute function app.audit_trigger();
create trigger audit_decisions after insert or update or delete on public.selection_decisions
  for each row execute function app.audit_trigger();
create trigger audit_announcements after insert or update or delete on public.announcements
  for each row execute function app.audit_trigger();

-- Création du profil et du rôle "participant" à l'inscription.
create function app.handle_new_user() returns trigger language plpgsql security definer
set search_path = public, app as $$
begin
  insert into public.profiles (id, email) values (new.id, lower(new.email)) on conflict do nothing;
  insert into public.user_roles (user_id, role) values (new.id, 'participant') on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function app.handle_new_user();

-- Profil : normalisation, contrôles et complétude. Le genre et la mention "moins de 18 ans"
-- ne changent plus une fois le profil complet (sauf pour l'organisation, avec trace).
create function app.profiles_guard() returns trigger language plpgsql security definer
set search_path = public, app as $$
declare v_done timestamptz;
begin
  if tg_op = 'UPDATE' then
    v_done := old.completed_at;
    new.id := old.id; new.email := old.email; new.created_at := old.created_at;
    new.completed_at := old.completed_at;
    if v_done is not null and not app.has_role('registration_manager', 'admin', 'super_admin') then
      if new.gender is distinct from old.gender then raise exception 'mt:gender_locked'; end if;
      if new.is_minor is distinct from old.is_minor then raise exception 'mt:minor_locked'; end if;
    end if;
  end if;
  new.last_name := nullif(regexp_replace(btrim(new.last_name), '\s+', ' ', 'g'), '');
  new.first_names := nullif(regexp_replace(btrim(new.first_names), '\s+', ' ', 'g'), '');
  new.field_of_study := nullif(btrim(new.field_of_study), '');
  new.referral := nullif(regexp_replace(lower(btrim(coalesce(new.referral, ''))), '[^a-z0-9-]', '', 'g'), '');
  new.phone := nullif(regexp_replace(coalesce(new.phone, ''), '[\s.\-()]', '', 'g'), '');
  if new.level is not null and not exists (select 1 from public.lookups where kind = 'level' and code = new.level) then
    raise exception 'mt:invalid_level'; end if;
  if new.source is not null and not exists (select 1 from public.lookups where kind = 'source' and code = new.source) then
    raise exception 'mt:invalid_source'; end if;
  if new.institution_id is not null and not exists (select 1 from public.institutions where id = new.institution_id and is_active) then
    raise exception 'mt:invalid_institution'; end if;
  if new.locality_id is not null and not exists (select 1 from public.localities where id = new.locality_id and is_eligible) then
    raise exception 'mt:invalid_locality'; end if;
  new.updated_at := now();
  if new.last_name is not null and new.first_names is not null and new.phone is not null
     and new.gender is not null and new.institution_id is not null and new.field_of_study is not null
     and new.level is not null and new.locality_id is not null then
    new.completed_at := coalesce(v_done, now());
  end if;
  return new;
end $$;
create trigger profiles_guard before insert or update on public.profiles
  for each row execute function app.profiles_guard();

-- Activité : réglages verrouillés après l'ouverture, statut modifié par fonction uniquement.
create function app.activities_guard() returns trigger language plpgsql security definer
set search_path = public, app as $$
begin
  if tg_op = 'UPDATE' then
    if old.status = 'results_published' and (to_jsonb(new) - 'results_published_at') is distinct from (to_jsonb(old) - 'results_published_at') then
      raise exception 'mt:activity_closed'; end if;
    if new.status is distinct from old.status and coalesce(current_setting('app.allow_status', true), '') <> '1' then
      raise exception 'mt:status_via_function'; end if;
    if old.status = 'published' and old.opens_at is not null and now() >= old.opens_at
       and (new.title, new.opens_at, new.closes_at, new.max_duration_minutes, new.max_attempts, new.easy_count, new.medium_count, new.hard_count)
           is distinct from
           (old.title, old.opens_at, old.closes_at, old.max_duration_minutes, old.max_attempts, old.easy_count, old.medium_count, old.hard_count) then
      raise exception 'mt:settings_locked'; end if;
  elsif new.status <> 'draft' and coalesce(current_setting('app.allow_status', true), '') <> '1' then
    raise exception 'mt:status_via_function';
  end if;
  return new;
end $$;
create trigger activities_guard before insert or update on public.activities
  for each row execute function app.activities_guard();

-- Code d'équipe aléatoire (alphabet sans caractères ambigus), format XXXX-XXXX.
create function app.new_team_code() returns text language plpgsql volatile as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTVWXYZ23456789';
  raw bytea; c text := ''; i int; idx int[] := array[0, 1, 2, 3, 4, 5, 9, 10];
begin
  loop
    raw := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := '';
    for i in 1..8 loop c := c || substr(alphabet, 1 + (get_byte(raw, idx[i]) % 30), 1); end loop;
    c := substr(c, 1, 4) || '-' || substr(c, 5, 4);
    exit when not exists (select 1 from public.team_codes where code = c);
  end loop;
  return c;
end $$;
