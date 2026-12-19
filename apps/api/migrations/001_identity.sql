begin;
create schema if not exists app;
create table if not exists app.schema_migrations (version text primary key, applied_at timestamptz not null default now());

create table app.users (
  id uuid primary key references auth.users(id) on delete restrict,
  status text not null default 'active' check (status in ('active','closing','closed')),
  adult_confirmed_at timestamptz not null,
  onboarding_completed_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now()
);
create table app.profiles (
  user_id uuid primary key references app.users(id) on delete cascade,
  handle text not null check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 80),
  bio text,
  coaching_description text,
  open_to_requests boolean not null default false
);
create unique index profiles_handle_uq on app.profiles (lower(handle));
create table app.preferences (
  user_id uuid primary key references app.users(id) on delete cascade,
  timezone text not null,
  locale text not null default 'en-IN',
  display_units text not null default 'kg' check (display_units in ('kg','lb')),
  rest_seconds integer not null default 90 check (rest_seconds between 0 and 3600)
);
create table app.privacy_settings (
  user_id uuid primary key references app.users(id) on delete cascade,
  searchable boolean not null default false,
  allow_friend_requests boolean not null default false,
  allow_trainer_requests boolean not null default false,
  allow_alerts boolean not null default false,
  research_opt_in boolean not null default false
);
create table app.session_controls (
  provider_session_id uuid primary key,
  owner_id uuid not null references app.users(id) on delete cascade,
  revoked_at timestamptz,
  expires_at timestamptz not null
);
create index session_controls_owner on app.session_controls(owner_id);
create table app.consent_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  purpose text not null,
  notice_version text not null,
  locale text not null,
  action text not null check (action in ('grant','withdraw')),
  effective_at timestamptz not null default now(),
  receipt_hash text not null
);
create index consent_events_user_time on app.consent_events(user_id,effective_at desc);
create table app.admin_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id) on delete cascade,
  capability text not null,
  issued_by uuid not null references app.users(id),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  case_ref text not null,
  created_at timestamptz not null default now(),
  check (user_id <> issued_by)
);
create table app.privacy_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references app.users(id),
  kind text not null check (kind in ('export','deletion','correction','grievance')),
  state text not null default 'pending',
  requested_at timestamptz not null default now(),
  due_at timestamptz not null,
  resolved_at timestamptz,
  encrypted_object_key text,
  expires_at timestamptz,
  hold_code text
);
create table app.idempotency (
  actor_id uuid not null references app.users(id),
  operation_key uuid not null,
  route text not null,
  request_hash text not null,
  result_ref uuid,
  status integer not null,
  expires_at timestamptz not null,
  primary key (actor_id,operation_key)
);
create table app.changes (
  seq bigint generated always as identity primary key,
  owner_id uuid not null references app.users(id),
  resource_kind text not null,
  resource_uuid uuid not null,
  revision bigint not null,
  deleted boolean not null default false,
  changed_at timestamptz not null default now()
);
create index changes_owner_seq on app.changes(owner_id,seq);
create table app.jobs (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  aggregate_uuid uuid not null,
  input_version bigint not null,
  state text not null default 'ready',
  available_at timestamptz not null default now(),
  lease_until timestamptz,
  attempts integer not null default 0,
  dedupe_key text not null unique
);
create index jobs_ready on app.jobs(available_at) where state='ready';
create table app.audit_events (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references app.users(id),
  subject_id uuid references app.users(id),
  relationship_id uuid,
  action text not null,
  scope text,
  decision text not null,
  policy_version bigint,
  request_id uuid not null,
  at_time timestamptz not null default now()
);
create index audit_subject_time on app.audit_events(subject_id,at_time desc);

revoke all on schema app from public, anon, authenticated;
revoke all on all tables in schema app from public, anon, authenticated;
alter default privileges in schema app revoke all on tables from public, anon, authenticated;
commit;
