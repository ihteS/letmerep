begin;
create table app.blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references app.users(id),
  blocked_id uuid not null references app.users(id),
  created_at timestamptz not null default now(),
  ended_at timestamptz,
  check (blocker_id <> blocked_id)
);
create unique index blocks_live_pair on app.blocks(blocker_id,blocked_id) where ended_at is null;
create index blocks_reverse on app.blocks(blocked_id,blocker_id) where ended_at is null;
create table app.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references app.users(id),
  subject_id uuid not null references app.users(id),
  category text not null,
  state text not null default 'open',
  case_ref text not null unique,
  assigned_to uuid references app.users(id),
  resolution text,
  created_at timestamptz not null default now(),
  check (reporter_id <> subject_id)
);
create table app.trainer_requests (
  id uuid primary key default gen_random_uuid(),
  client_user_id uuid not null references app.users(id),
  trainer_user_id uuid not null references app.users(id),
  status text not null default 'pending' check (status in ('pending','accepted','rejected','cancelled','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  decided_at timestamptz,
  check (client_user_id <> trainer_user_id),
  unique (id,client_user_id,trainer_user_id)
);
create unique index trainer_requests_pending on app.trainer_requests(client_user_id,trainer_user_id) where status='pending';
create index trainer_requests_inbox on app.trainer_requests(trainer_user_id,status,created_at desc);
create table app.trainer_relationships (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null unique,
  client_user_id uuid not null,
  trainer_user_id uuid not null,
  status text not null default 'active' check (status in ('active','terminated')),
  accepted_at timestamptz not null default now(),
  terminated_at timestamptz,
  policy_version bigint not null default 1,
  check (client_user_id <> trainer_user_id),
  check ((status='active' and terminated_at is null) or (status='terminated' and terminated_at is not null)),
  foreign key (request_id,client_user_id,trainer_user_id)
    references app.trainer_requests(id,client_user_id,trainer_user_id)
);
create unique index trainer_one_active_client on app.trainer_relationships(client_user_id) where status='active';
create unique index trainer_active_pair on app.trainer_relationships(client_user_id,trainer_user_id) where status='active';
create index trainer_roster on app.trainer_relationships(trainer_user_id,status,client_user_id);
create table app.trainer_permissions (
  relationship_id uuid not null references app.trainer_relationships(id),
  scope text not null check (scope in ('workouts','performance','meals','nutrition','weight','measurements','rankings','activity')),
  is_granted boolean not null default false,
  data_from timestamptz,
  expires_at timestamptz,
  granted_at timestamptz,
  revoked_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by uuid not null references app.users(id),
  primary key (relationship_id,scope),
  check ((not is_granted) or (data_from is not null and expires_at > data_from))
);
create table app.permission_events (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references app.trainer_relationships(id),
  scope text not null,
  actor_id uuid not null references app.users(id),
  action text not null check (action in ('grant','revoke')),
  effective_at timestamptz not null default now(),
  policy_version bigint not null
);
create index permission_events_link on app.permission_events(relationship_id,effective_at desc);
create table app.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references app.users(id),
  kind text not null,
  opaque_event_id uuid not null,
  dedupe_key text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  expires_at timestamptz,
  unique(recipient_id,dedupe_key)
);
create index notifications_unread on app.notifications(recipient_id,created_at desc) where read_at is null;
alter table app.audit_events add constraint audit_relationship_fk foreign key (relationship_id) references app.trainer_relationships(id);
revoke all on all tables in schema app from public, anon, authenticated;
commit;
