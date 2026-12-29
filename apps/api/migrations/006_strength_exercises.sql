begin;

with catalogue(exercise_id, variation_id, label, code) as (values
  ('10000000-0000-4000-8000-000000000003'::uuid, '10000000-0000-4000-8000-000000000004'::uuid, 'Barbell back squat', 'barbell-back-squat-v1'),
  ('10000000-0000-4000-8000-000000000005'::uuid, '10000000-0000-4000-8000-000000000006'::uuid, 'Conventional deadlift', 'conventional-deadlift-v1'),
  ('10000000-0000-4000-8000-000000000007'::uuid, '10000000-0000-4000-8000-000000000008'::uuid, 'Barbell overhead press', 'barbell-overhead-press-v1'),
  ('10000000-0000-4000-8000-000000000009'::uuid, '10000000-0000-4000-8000-000000000010'::uuid, 'Bent-over barbell row', 'bent-over-barbell-row-v1'),
  ('10000000-0000-4000-8000-000000000011'::uuid, '10000000-0000-4000-8000-000000000012'::uuid, 'Romanian deadlift', 'romanian-deadlift-v1'),
  ('10000000-0000-4000-8000-000000000013'::uuid, '10000000-0000-4000-8000-000000000014'::uuid, 'Barbell bench press', 'barbell-bench-press-v1'),
  ('10000000-0000-4000-8000-000000000015'::uuid, '10000000-0000-4000-8000-000000000016'::uuid, 'Lat pulldown', 'lat-pulldown-v1'),
  ('10000000-0000-4000-8000-000000000017'::uuid, '10000000-0000-4000-8000-000000000018'::uuid, 'Seated cable row', 'seated-cable-row-v1'),
  ('10000000-0000-4000-8000-000000000019'::uuid, '10000000-0000-4000-8000-000000000020'::uuid, 'Leg press', 'leg-press-v1'),
  ('10000000-0000-4000-8000-000000000021'::uuid, '10000000-0000-4000-8000-000000000022'::uuid, 'Leg extension', 'leg-extension-v1'),
  ('10000000-0000-4000-8000-000000000023'::uuid, '10000000-0000-4000-8000-000000000024'::uuid, 'Seated leg curl', 'seated-leg-curl-v1'),
  ('10000000-0000-4000-8000-000000000025'::uuid, '10000000-0000-4000-8000-000000000026'::uuid, 'Cable triceps pushdown', 'cable-triceps-pushdown-v1'),
  ('10000000-0000-4000-8000-000000000027'::uuid, '10000000-0000-4000-8000-000000000028'::uuid, 'Barbell curl', 'barbell-curl-v1'),
  ('10000000-0000-4000-8000-000000000029'::uuid, '10000000-0000-4000-8000-000000000030'::uuid, 'Barbell hip thrust', 'barbell-hip-thrust-v1'),
  ('10000000-0000-4000-8000-000000000031'::uuid, '10000000-0000-4000-8000-000000000032'::uuid, 'Barbell front squat', 'barbell-front-squat-v1')
), added as (
  insert into app.exercises(id, canonical_name)
  select exercise_id, label from catalogue
  on conflict (id) do nothing
)
insert into app.exercise_versions(id, exercise_id, revision, label, protocol_code)
select variation_id, exercise_id, 1, label, code from catalogue
on conflict (id) do nothing;

commit;
