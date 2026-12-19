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
    for (const name of ['001_identity.sql','002_relationships.sql','003_reauth.sql']) {
      await db.exec(readFileSync(resolve(folder,name),'utf8'));
    }
    const ids = ['00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004'];
    for (const id of ids) {
      await db.query('insert into auth.users(id,email_confirmed_at) values($1,now())',[id]);
      await db.query('insert into app.users(id,adult_confirmed_at) values($1,now())',[id]);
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
