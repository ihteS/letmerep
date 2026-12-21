import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';

test('one user can coach several people and be someone else’s client, with no automatic grants', async () => {
  const db = new PGlite();
  try {
    await db.exec('create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);');
    const folder = resolve(import.meta.dirname, '../migrations');
    for (const name of ['001_identity.sql','002_relationships.sql','003_reauth.sql','004_workouts.sql','005_optional_legacy_age.sql']) {
      await db.exec(readFileSync(resolve(folder,name),'utf8'));
    }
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
    const folder = resolve(import.meta.dirname, '../migrations');
    for (const name of ['001_identity.sql','002_relationships.sql','003_reauth.sql','004_workouts.sql','005_optional_legacy_age.sql'])
      await db.exec(readFileSync(resolve(folder,name),'utf8'));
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
