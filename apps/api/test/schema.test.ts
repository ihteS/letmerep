import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { Kysely, PostgresDialect } from 'kysely';
import { randomUUID } from 'node:crypto';
import { WorkoutController } from '../src/workouts.js';
import type { Db, Database } from '../src/db.js';
import { bench, complete, demoExercises, duration, repeat, restore, starterRoutine, syncBody, targets, timeline } from '../../mobile/lib/training.js';

async function migrate(db: PGlite) {
  const folder = resolve(import.meta.dirname, '../migrations');
  for (const name of readdirSync(folder).filter(file => /^\d+.*\.sql$/.test(file)).sort())
    await db.exec(readFileSync(resolve(folder,name),'utf8'));
}

test('the sample routine only uses available exercises and starts with empty sets', () => {
  assert.deepEqual(starterRoutine([bench]), []);
  const moves = starterRoutine(demoExercises);
  assert.equal(moves.length, 3);
  assert.ok(moves.every(move => move.sets.length === 1 && !move.sets[0].done && !move.sets[0].loadKg && !move.sets[0].reps));
  assert.equal(duration(-1), '0:00');
  assert.equal(duration(90_500), '1:30');
  assert.equal(duration(3_661_000), '1:01:01');
});

test('repeat, retry, and recover an ordered workout without counting unchecked targets', async () => {
  const db = new PGlite();
  // Adapt the pg client calls used by Kysely to the embedded PostgreSQL connection.
  const pool = {
    async connect() { return { query: db.query.bind(db), release() {} }; },
    async end() { await db.close(); },
  };
  const sql = new Kysely<Database>({ dialect: new PostgresDialect({ pool: pool as unknown as Db['pool'] }) });
  const api = new WorkoutController({ sql } as Db);
  try {
    await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);');
    await migrate(db);
    const id = randomUUID();
    await db.query('insert into auth.users(id) values($1)', [id]);
    await db.query('insert into app.users(id) values($1)', [id]);
    const req = { headers: {}, principal: { id, sessionId: randomUUID(), exp: 0, active: true } };
    const exercises = await api.exercises(req);
    assert.deepEqual(exercises.map(({ id, label }) => ({ id, label })), demoExercises);
    const squat = exercises.find(e => e.label === 'Barbell back squat')!;
    const legacy = { sessionId: randomUUID(), operationId: randomUUID(), startedAt: '2025-05-01T20:00:00Z',
      endedAt: '2025-05-01T20:20:00Z', sourceZone: 'Asia/Kolkata', sets: [{ reps: '5', loadKg: '62.5' }] };
    const pending = restore(legacy);
    assert.ok('operationId' in pending);
    assert.equal(pending.operationId, legacy.operationId);
    const overdue = restore({ ...legacy, endedAt: '2025-05-03T20:20:00Z' });
    assert.ok('sessionId' in overdue);
    assert.equal(overdue.moves[0].sets[0].loadKg, '62.5');
    const original = syncBody(pending);
    await api.sync(req, original);
    assert.equal((await api.sync(req, syncBody(JSON.parse(JSON.stringify(pending))))).replayed, true);
    const draft = { sessionId: randomUUID(), startedAt: legacy.startedAt, sourceZone: legacy.sourceZone,
      restUntil: null, moves: [bench, squat, bench].map((exercise,i) => ({ ...exercise, sets: [
        { reps: String(i + 1), loadKg: '62.525', done: true },
        { reps: '', loadKg: '', done: false },
        { reps: '8', loadKg: '50', done: true },
      ] })) };
    const body = syncBody(complete(draft, randomUUID(), legacy.endedAt));
    await assert.rejects(api.sync(req, { ...body, moves: [body.moves[0], { ...body.moves[1], variationId: randomUUID() }] }), /Unknown exercise/);
    assert.equal((await api.history(req)).length, 1);
    await api.sync(req, body);
    const row = (await api.history(req)).find(r => r.id === draft.sessionId)!;
    assert.equal(row.local_day, '2025-05-02');
    assert.equal(row.source_zone, legacy.sourceZone);
    const history = JSON.parse(JSON.stringify(await api.history(req)));
    const ordered = timeline([pending], [...history, { ...row, id: 'newer', started_at: '2025-05-02T00:00:00Z' }]);
    assert.equal(ordered[0].id, 'newer');
    assert.equal(ordered.length, 3);
    const offline = ordered.find(entry => entry.id === pending.id)!;
    assert.equal(offline.revision, 0);
    assert.equal(offline.local_day, row.local_day);
    assert.equal(row.move_count, 3);
    assert.equal(row.first_exercise, bench.label);
    assert.equal(row.set_count, 6);
    const detail = await api.detail(req, draft.sessionId);
    assert.deepEqual(detail.moves.map(m => m.variationId), [bench.id, squat.id, bench.id]);
    assert.deepEqual(detail.moves.map(m => m.sets.map(s => s.reps)), [[1,8],[2,8],[3,8]]);
    const next = repeat(JSON.parse(JSON.stringify(detail)));
    assert.equal(next[0].sets[0].loadKg, '62.525');
    assert.throws(() => complete({ ...draft, moves: next }, randomUUID(), legacy.endedAt), /Check off/);
    assert.ok(targets(draft.moves).every(m => m.sets.every(set => !set.done)));
    await assert.rejects(api.detail({ ...req, principal: { ...req.principal, id: randomUUID() } }, row.id), /unavailable/);
  } finally { await sql.destroy(); }
});

test('one user can coach several people and be someone else’s client, with no automatic grants', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);');
    await migrate(db);
    const ids = ['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004'];
    for (const id of ids) {
      await db.query('insert into auth.users(id,email_confirmed_at) values($1,now())',[id]);
      await db.query('insert into app.users(id) values($1)',[id]);
    }
    const [a,b,c,d]=ids;
    const request = async (client:string,trainer:string) => {
      const result=await db.query<{id:string}>("insert into app.trainer_requests(client_user_id,trainer_user_id,expires_at) values($1,$2,now()+interval '7 days') returning id",[client,trainer]);
      return result.rows[0].id;
    };
    const accept = async (client:string,trainer:string) => {
      const id=await request(client,trainer);
      await db.query("update app.trainer_requests set status='accepted' where id=$1",[id]);
      const result=await db.query<{id:string}>('insert into app.trainer_relationships(request_id,client_user_id,trainer_user_id) values($1,$2,$3) returning id',[id,client,trainer]);
      return result.rows[0].id;
    };
    const ab=await accept(a,b);
    await accept(c,b);
    await accept(b,d);
    const grants=await db.query('select * from app.trainer_permissions where relationship_id=$1',[ab]);
    assert.equal(grants.rows.length,0);
    await assert.rejects(accept(a,d),/duplicate key value/);
    await assert.rejects(request(a,a),/check constraint/);
    await db.query("insert into app.trainer_permissions(relationship_id,scope,is_granted,data_from,expires_at,updated_by) values($1,'performance',true,now(),now()+interval '30 days',$2)",[ab,a]);
    await assert.rejects(db.query("insert into app.trainer_permissions(relationship_id,scope,is_granted,data_from,expires_at,updated_by) values($1,'photos',true,now(),now()+interval '30 days',$2)",[ab,a]),/check constraint/);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from app.trainer_relationships'),/permission denied/);
    await db.exec('reset role');
  } finally { await db.close(); }
});

test('workout revisions preserve prior sets and reject invalid records', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);');
    await migrate(db);
    const catalogue = await db.query('select distinct protocol_code from app.exercise_versions');
    assert.ok(catalogue.rows.length >= 16);
    const owner='00000000-0000-4000-8000-000000000001';
    const other='00000000-0000-4000-8000-000000000002';
    for (const id of [owner,other]) {
      await db.query('insert into auth.users(id,email_confirmed_at) values($1,now())',[id]);
      await db.query('insert into app.users(id) values($1)',[id]);
    }
    const session='20000000-0000-4000-8000-000000000001';
    const move='20000000-0000-4000-8000-000000000002';
    await db.query('insert into app.sessions(id,owner_id) values($1,$2)',[session,owner]);
    await db.query("insert into app.session_revisions(session_id,revision,state,started_at,ended_at,source_zone,local_day) values($1,1,'completed',now(),now(),'Asia/Kolkata',current_date)",[session]);
    await db.query('insert into app.session_moves(id,session_id,revision,variation_id,position) values($1,$2,1,$3,1)',[move,session,'10000000-0000-4000-8000-000000000002']);
    await db.query('insert into app.workout_sets(id,move_id,position,reps,load_g) values($1,$2,1,5,60000)',['20000000-0000-4000-8000-000000000003',move]);
    const operation='20000000-0000-4000-8000-000000000005';
    await db.query('insert into app.workout_operations(owner_id,operation_id,request_hash,session_id,revision) values($1,$2,$3,$4,1)',[owner,operation,'hash',session]);
    await assert.rejects(db.query('insert into app.workout_operations(owner_id,operation_id,request_hash,session_id,revision) values($1,$2,$3,$4,1)',[owner,operation,'changed',session]),/duplicate key value/);
    await assert.rejects(db.query('insert into app.workout_sets(id,move_id,position,reps,load_g) values($1,$2,2,0,60000)',['20000000-0000-4000-8000-000000000004',move]),/check constraint/);
    await db.query("insert into app.session_revisions(session_id,revision,state,started_at,ended_at,source_zone,local_day) values($1,2,'voided',now(),now(),'Asia/Kolkata',current_date)",[session]);
    await db.query('update app.sessions set current_rev=2,deleted_at=now() where id=$1',[session]);
    const history=await db.query<{revision:number;reps:number}>('select r.revision,ws.reps from app.session_revisions r join app.session_moves m on m.session_id=r.session_id and m.revision=r.revision join app.workout_sets ws on ws.move_id=m.id where r.session_id=$1',[session]);
    assert.deepEqual(history.rows,[{revision:1,reps:5}]);
    const own=await db.query('select id from app.sessions where id=$1 and owner_id=$2 and deleted_at is null',[session,other]);
    assert.equal(own.rows.length,0);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from app.workout_sets'),/permission denied/);
  } finally { await db.close(); }
});
