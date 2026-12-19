begin;
alter table app.session_controls add column reauthenticated_at timestamptz;
commit;
