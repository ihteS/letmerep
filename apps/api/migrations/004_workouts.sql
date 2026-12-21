begin;

create table app.exercises (
  id uuid primary key,
  canonical_name text not null
);
create table app.exercise_versions (
  id uuid primary key,
  exercise_id uuid not null references app.exercises(id),
  revision integer not null check (revision > 0),
  label text not null,
  protocol_code text not null,
  unique (exercise_id,revision)
);

insert into app.exercises(id,canonical_name) values
  ('10000000-0000-4000-8000-000000000001','Barbell bench press');
insert into app.exercise_versions(id,exercise_id,revision,label,protocol_code) values
  ('10000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001',1,'Paused barbell bench press','paused-bench-v1');

create table app.sessions (
  id uuid primary key,
  owner_id uuid not null references app.users(id),
  current_rev integer not null default 0 check (current_rev >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index sessions_owner_history on app.sessions(owner_id,created_at desc);
create table app.session_revisions (
  session_id uuid not null references app.sessions(id),
  revision integer not null check (revision > 0),
  state text not null check (state in ('completed','voided')),
  started_at timestamptz not null,
  ended_at timestamptz not null,
  source_zone text not null,
  local_day date not null,
  recorded_at timestamptz not null default now(),
  primary key (session_id,revision),
  check (ended_at >= started_at)
);
create table app.session_moves (
  id uuid primary key,
  session_id uuid not null,
  revision integer not null,
  variation_id uuid not null references app.exercise_versions(id),
  position integer not null check (position > 0),
  unique (session_id,revision,position),
  foreign key (session_id,revision) references app.session_revisions(session_id,revision)
);
create table app.workout_sets (
  id uuid primary key,
  move_id uuid not null references app.session_moves(id),
  position integer not null check (position > 0),
  reps integer not null check (reps between 1 and 1000),
  load_g integer not null check (load_g between 0 and 2000000),
  unique (move_id,position)
);
create table app.workout_operations (
  owner_id uuid not null references app.users(id),
  operation_id uuid not null,
  request_hash text not null,
  session_id uuid not null references app.sessions(id),
  revision integer not null,
  primary key (owner_id,operation_id),
  foreign key (session_id,revision) references app.session_revisions(session_id,revision)
);

revoke all on all tables in schema app from public, anon, authenticated;
commit;
