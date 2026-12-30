import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { Kysely, PostgresDialect } from 'kysely';
import { createHash, randomUUID } from 'node:crypto';
import { WorkoutController } from '../src/workouts.js';
import { chatRevision, parseMessage, prepareMessage } from '../../mobile/lib/chat.js';
import { HealthController, MeController } from '../src/routes.js';
import { AuthGuard, type RequestWithPrincipal } from '../src/auth.js';
import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import type { Db, Database } from '../src/db.js';
import { bench, complete, demoExercises, duration, filterHistory, repeat, restore, starterRoutine, syncBody, targets, timeline } from '../../mobile/lib/training.js';

async function migrate(db: PGlite) {
  const folder = resolve(import.meta.dirname, '../migrations');
  for (const name of readdirSync(folder).filter(file => /^\d+.*\.sql$/.test(file)).sort())
    await db.exec(readFileSync(resolve(folder,name),'utf8'));
}

test('health reports database downtime without exposing connection details', async () => {
  const offline = new HealthController({ health: async () => { throw new Error('private connection details'); } } as unknown as Db);
  await assert.rejects(offline.get(), { status: 503, message: 'Database unavailable' });
  const online = new HealthController({ health: async () => {} } as Db);
  assert.deepEqual(await online.get(), { status: 'ok' });
});

test('the sample routine only uses available exercises and starts with empty sets', () => {
  assert.deepEqual(starterRoutine([bench]), []);
  const moves = starterRoutine(demoExercises);
  assert.equal(moves.length, 3);
  assert.ok(moves.every(move => move.sets.length === 1 && !move.sets[0].done && !move.sets[0].loadKg && !move.sets[0].reps));
  assert.equal(duration(-1), '0:00');
  assert.equal(duration(90_500), '1:30');
  assert.equal(duration(3_661_000), '1:01:01');
});

function embeddedDatabase(db: PGlite) {
  // Adapt the pg client calls used by Kysely to the embedded PostgreSQL connection.
  const pool = {
    async connect() { return { query: db.query.bind(db), release() {} }; },
    async end() { await db.close(); },
  };
  return new Kysely<Database>({ dialect: new PostgresDialect({ pool: pool as unknown as Db['pool'] }) });
}

test('verified sign-in, profile setup, session recovery and logout distinguish downtime from rejection', async t => {
  const db = new PGlite();
  const sql = embeddedDatabase(db);
  t.after(() => sql.destroy());
  await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);');
  await migrate(db);
  await db.exec('set search_path=app,public');
  const id = randomUUID();
  await db.query('insert into auth.users(id) values($1)', [id]);
  const issuer = 'https://auth.example.test';
  const env = { DATABASE_URL: 'postgresql://localhost/test', SUPABASE_URL: issuer, SUPABASE_PUBLISHABLE_KEY: 'test', PGSSL: 'false' };
  const previous = { ...process.env };
  Object.assign(process.env, env);
  t.after(() => {
    for (const key of Object.keys(env)) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  });
  const pair = await generateKeyPair('ES256');
  const key = await exportJWK(pair.publicKey);
  let available = false;
  t.mock.method(globalThis, 'fetch', async () => available
    ? Response.json({ keys: [key] }) : new Response(null, { status: 503 }));
  const store = { sql } as Db;
  const auth = new AuthGuard(new Reflector(), store);
  const me = new MeController(store);
  const token = await new SignJWT({ role: 'authenticated', session_id: randomUUID() })
    .setProtectedHeader({ alg: 'ES256' }).setSubject(id).setExpirationTime('5m')
    .setIssuer(issuer + '/auth/v1').setAudience('authenticated').sign(pair.privateKey);
  const context = new ExecutionContextHost([{ headers: { authorization: 'Bearer ' + token } }], MeController, me.session);
  await assert.rejects(auth.canActivate(context), { status: 503 });
  available = true;
  await auth.canActivate(context);
  const req = context.switchToHttp().getRequest<RequestWithPrincipal>();
  await assert.rejects(me.session(req), { status: 403 });
  await db.query('update auth.users set email_confirmed_at=now() where id=$1', [id]);
  assert.equal((await me.session(req)).onboardingRequired, true);
  await auth.canActivate(context);
  await me.saveProfile(req, { displayName: 'Test member', timezone: 'UTC' });
  assert.equal((await me.session(req)).onboardingRequired, false);
  assert.equal((await me.profile(req))?.display_name, 'Test member');
  await me.logout(req);
  await assert.rejects(auth.canActivate(context), { status: 401 });
  await db.exec('reset search_path');
  await assert.rejects(auth.canActivate(context), { status: 503 });
});

test('repeat, retry, and recover an ordered workout without counting unchecked targets', async () => {
  const db = new PGlite();
  const sql = embeddedDatabase(db);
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
    assert.equal(row.volume_g, 6 * 62525 + 24 * 50000);
    assert.equal(row.exercise_labels.length, 2);
    assert.equal(filterHistory(history, 'SQUAT  back')[0].id, draft.sessionId);
    assert.equal(filterHistory(history, 'squat press').length, 0);
    assert.equal(filterHistory(ordered, 'paused').length, 3);
    assert.equal(filterHistory([{ ...offline, exercise_labels: undefined }], 'bench').length, 1);
    assert.equal(offline.volume_g, 312500);
    const detail = await api.detail(req, draft.sessionId);
    assert.deepEqual(detail.moves.map(m => m.variationId), [bench.id, squat.id, bench.id]);
    assert.deepEqual(detail.moves.map(m => m.sets.map(s => s.reps)), [[1,8],[2,8],[3,8]]);
    const next = repeat(JSON.parse(JSON.stringify(detail)));
    assert.equal(next[0].sets[0].loadKg, '62.525');
    assert.throws(() => complete({ ...draft, moves: next }, randomUUID(), legacy.endedAt), /Check off/);
    assert.ok(targets(draft.moves).every(m => m.sets.every(set => !set.done)));
    await assert.rejects(api.detail({ ...req, principal: { ...req.principal, id: randomUUID() } }, row.id), /unavailable/);

    const now = new Date();
    const first = chatRevision(null, parseMessage('Leg press 130kg 12 reps', exercises), now, randomUUID);
    const second = chatRevision(first, parseMessage('10 reps', exercises, first.moves[0]), now, randomUUID);
    await api.sync(req, syncBody(first));
    await api.sync(req, syncBody(second));
    assert.equal((await api.sync(req, syncBody(first))).replayed, true);
    const daily = (await api.history(req)).filter(r => r.id === first.id);
    assert.equal(daily.length, 1);
    assert.equal(daily[0].volume_g, 2860000);
    assert.equal(daily[0].set_count, 2);
    assert.deepEqual((await api.detail(req, first.id)).moves, second.moves);
  } finally { await sql.destroy(); }
});

test('personal exercises are private, retry verification, and work with ordered workout sync', async () => {
  const db = new PGlite();
  const sql = embeddedDatabase(db);
  let calls = 0;
  class TestController extends WorkoutController {
    protected verify = async (name: string) => {
      assert.equal(name, 'T-bar row');
      return ++calls === 1 ? 'pending' as const : 'verified' as const;
    };
  }
  const api = new TestController({ sql } as Db);
  try {
    await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);');
    await migrate(db);
    const account = async () => {
      const id = randomUUID();
      await db.query('insert into auth.users(id) values($1)', [id]);
      await db.query('insert into app.users(id) values($1)', [id]);
      return { headers: {}, principal: { id, sessionId: randomUUID(), exp: 0, active: true } };
    };
    const first = await account(), other = await account();
    await assert.rejects(api.register(first, { label: '   ' }), /Invalid exercise/);
    const saved = await api.register(first, { label: 'T-bar row' });
    assert.equal(saved.verification, 'pending');
    const checked = await api.register(first, { label: 'T BAR  ROW' });
    assert.equal(checked.id, saved.id);
    assert.equal(checked.verification, 'verified');
    assert.deepEqual(await api.register(first, { label: 't-bar row' }), checked);
    assert.equal(calls, 2);
    assert.equal((await api.exercises(first)).length, demoExercises.length + 1);
    assert.equal((await api.exercises(other)).length, demoExercises.length);
    const now = new Date();
    const { entry: move } = await prepareMessage('T-bar row 30kg 10 reps', demoExercises, undefined,
      first.principal.id, async seed => createHash('sha256').update(seed).digest('hex'));
    assert.equal(move.variationId, checked.id);
    const workout = chatRevision(null, move, now, randomUUID);
    await assert.rejects(api.sync(other, syncBody(workout)), /Unknown exercise/);
    await api.sync(first, syncBody(workout));
    assert.deepEqual((await api.detail(first, workout.id)).moves, [move]);
    assert.notEqual((await api.register(other, { label: 'T-bar row' })).id, saved.id);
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
