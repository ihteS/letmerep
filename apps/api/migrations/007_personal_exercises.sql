begin;

-- Seeded versions have no owner. Every personal exercise belongs to exactly one account.
alter table app.exercise_versions
  add column owner_id uuid references app.users(id) on delete cascade,
  add column name_key text,
  add column verification text,
  add constraint personal_exercise_fields check (
    (owner_id is null and name_key is null and verification is null) or
    (owner_id is not null and name_key is not null and verification is not null
      and verification in ('pending', 'verified', 'uncertain'))
  ),
  add constraint personal_exercise_name unique (owner_id, name_key);

commit;
