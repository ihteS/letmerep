import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';

export const PAUSED_BENCH_ID = '10000000-0000-4000-8000-000000000002';
export type WorkoutSet = { reps: string; loadKg: string };
export type WorkoutDraft = {
  sessionId: string;
  operationId: string;
  startedAt: string;
  endedAt: string | null;
  sourceZone: string;
  sets: WorkoutSet[];
};

const connections = new Map<string, Promise<SQLite.SQLiteDatabase>>();
const writes = new Map<string, Promise<unknown>>();

function serialize<T>(ownerId: string, work: () => Promise<T>): Promise<T> {
  const previous = writes.get(ownerId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(work);
  writes.set(ownerId, next);
  void next.finally(() => { if (writes.get(ownerId) === next) writes.delete(ownerId); }).catch(() => {});
  return next;
}

async function ownerDb(ownerId: string): Promise<SQLite.SQLiteDatabase> {
  if (!/^[0-9a-f-]{36}$/i.test(ownerId)) throw new Error('Invalid owner');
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
      );`);
      return db;
    })().catch((error) => { connections.delete(ownerId); throw error; });
    connections.set(ownerId, pending);
  }
  return pending;
}

export function newDraft(): WorkoutDraft {
  return {
    sessionId: Crypto.randomUUID(), operationId: Crypto.randomUUID(),
    startedAt: new Date().toISOString(), endedAt: null,
    sourceZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    sets: [{ reps: '5', loadKg: '0' }],
  };
}

export async function loadDraft(ownerId: string): Promise<WorkoutDraft | null> {
  const db = await ownerDb(ownerId);
  const row = await db.getFirstAsync<{ payload: string }>('select payload from draft where id = 1');
  return row ? JSON.parse(row.payload) as WorkoutDraft : null;
}

export async function saveDraft(ownerId: string, draft: WorkoutDraft): Promise<void> {
  await serialize(ownerId, async () => {
    const db = await ownerDb(ownerId);
    await db.runAsync('insert into draft(id,payload) values(1,?) on conflict(id) do update set payload=excluded.payload', JSON.stringify(draft));
  });
}

export async function clearDraft(ownerId: string): Promise<void> {
  await serialize(ownerId, async () => {
    const db = await ownerDb(ownerId);
    await db.runAsync('delete from draft where id=1');
  });
}
