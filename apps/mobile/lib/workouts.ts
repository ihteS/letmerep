import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { demoExercises, mergeExercises, restore, type Detail, type Draft, type Exercise, type HistoryRow, type Pending, type Routine } from './training';

const connections = new Map<string, Promise<SQLite.SQLiteDatabase>>();
const writes = new Map<string, Promise<unknown>>();

function serialize<T>(ownerId: string, work: (db: SQLite.SQLiteDatabase) => Promise<T>): Promise<T> {
  const previous = writes.get(ownerId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(() => ownerDb(ownerId)).then(work);
  writes.set(ownerId, next);
  void next.finally(() => { if (writes.get(ownerId) === next) writes.delete(ownerId); }).catch(() => {});
  return next;
}

async function ownerDb(ownerId: string): Promise<SQLite.SQLiteDatabase> {
  if (!/^[0-9a-f-]{36}$/i.test(ownerId) && !(__DEV__ && ownerId === 'demo')) throw new Error('Invalid owner');
  let pending = connections.get(ownerId);
  if (!pending) {
    pending = (async () => {
      const keyName = `letmerep.workout.key.${ownerId}`;
      let key = await SecureStore.getItemAsync(keyName);
      if (!key) {
        key = Array.from(await Crypto.getRandomBytesAsync(32), (byte) => byte.toString(16).padStart(2, '0')).join('');
        await SecureStore.setItemAsync(keyName, key);
      }
      if (!/^[0-9a-f]{64}$/.test(key)) throw new Error('Invalid local encryption key');
      const db = await SQLite.openDatabaseAsync(`workout-${ownerId}.db`);
      await db.execAsync(`PRAGMA key = "x'${key}'";`);
      const cipher = await db.getFirstAsync<{ cipher_version: string }>('PRAGMA cipher_version');
      if (!cipher?.cipher_version) throw new Error('Encrypted development build required');
      await db.getFirstAsync('SELECT count(*) FROM sqlite_master');
      await db.execAsync(`create table if not exists draft (
        id integer primary key check (id = 1),
        payload text not null
      );
      create table if not exists routines (name text primary key, payload text not null);
      create table if not exists library (key text primary key, payload text not null);
      create table if not exists personal_exercises (id text primary key, payload text not null);
      create table if not exists pending (id text primary key, payload text not null);
      create table if not exists details (id text primary key, revision integer not null, payload text not null);`);
      return db;
    })().catch((error) => { connections.delete(ownerId); throw error; });
    connections.set(ownerId, pending);
  }
  return pending;
}

type Row = { payload: string };
async function readPending(db: SQLite.SQLiteDatabase): Promise<Pending[]> {
  return (await db.getAllAsync<Row>('select payload from pending order by rowid')).map(row => JSON.parse(row.payload));
}

async function enqueue(db: SQLite.SQLiteDatabase, workout: Pending) {
  await db.withTransactionAsync(async () => {
    await db.runAsync('insert into pending(id,payload) values(?,?)', workout.id, JSON.stringify(workout));
    await db.runAsync('delete from draft where id=1');
  });
}

export function loadTraining(owner: string) {
  return serialize(owner, async db => {
    const row = await db.getFirstAsync<Row>('select payload from draft where id=1');
    const saved = row && restore(JSON.parse(row.payload));
    if (saved && 'operationId' in saved) await enqueue(db, saved);
    const routines: Routine[] = (await db.getAllAsync<Row>('select payload from routines order by name')).map(r => JSON.parse(r.payload));
    const chat = await db.getFirstAsync<Row>("select payload from library where key='chat'");
    const catalogue = await db.getFirstAsync<Row>("select payload from library where key='exercises'");
    const personal: Exercise[] = (await db.getAllAsync<Row>('select payload from personal_exercises')).map(row => JSON.parse(row.payload));
    const history = await db.getFirstAsync<Row>("select payload from library where key='history'");
    return {
      draft: saved && 'sessionId' in saved ? saved : null, routines, pending: await readPending(db),
      chat: chat ? JSON.parse(chat.payload) as Pending : null,
      exercises: mergeExercises(personal, catalogue ? JSON.parse(catalogue.payload) as Exercise[] : demoExercises),
      history: history ? JSON.parse(history.payload) as HistoryRow[] : [],
    };
  });
}

export function saveDraft(owner: string, draft: Draft | null) {
  return serialize(owner, db => draft
    ? db.runAsync('insert or replace into draft(id,payload) values(1,?)', JSON.stringify(draft))
    : db.runAsync('delete from draft where id=1'));
}

export function storeRoutine(owner: string, name: string, routine: Routine | null) {
  return serialize(owner, db => routine
    ? db.runAsync('insert or replace into routines(name,payload) values(?,?)', name.toLowerCase(), JSON.stringify(routine))
    : db.runAsync('delete from routines where name=?', name.toLowerCase()));
}

// Keep each operation immutable through retries, even when another message arrives
// mid-sync. Chat saves never consume a draft from the routine editor.
export function queueChat(owner: string, item: Pending, created?: Exercise) {
  return serialize(owner, db => db.withTransactionAsync(async () => {
    if (created) await db.runAsync('insert or ignore into personal_exercises(id,payload) values(?,?)', created.id, JSON.stringify(created));
    const payload = JSON.stringify(item);
    await db.runAsync('insert into pending(id,payload) values(?,?)', item.operationId, payload);
    await db.runAsync("insert or replace into library(key,payload) values('chat',?)", payload);
  }));
}

export function queueWorkout(owner: string, workout: Pending) {
  return serialize(owner, db => enqueue(db, workout));
}

export function cacheList(owner: string, key: 'exercises' | 'history', rows: Exercise[] | HistoryRow[]) {
  return serialize(owner, db => db.runAsync('insert or replace into library(key,payload) values(?,?)', key, JSON.stringify(rows)));
}

export function cachedDetail(owner: string, row: HistoryRow) {
  return serialize(owner, async db => {
    const result = await db.getFirstAsync<Row>('select payload from details where id=? and revision=?', row.id, row.revision);
    return result ? JSON.parse(result.payload) as Detail : null;
  });
}

export function cacheDetail(owner: string, detail: Detail, revision: number) {
  return serialize(owner, db => db.runAsync('insert or replace into details(id,revision,payload) values(?,?,?)',
    detail.id, revision, JSON.stringify(detail)));
}

export function acknowledge(owner: string, item: Pending, revision: number, history: HistoryRow[]) {
  return serialize(owner, db => db.withTransactionAsync(async () => {
    await db.runAsync('insert or replace into details(id,revision,payload) values(?,?,?)', item.id, revision, JSON.stringify(item));
    await db.runAsync("insert or replace into library(key,payload) values('history',?)", JSON.stringify(history));
    await db.runAsync('delete from pending where id=?', item.baseRevision == null ? item.id : item.operationId);
  }));
}
