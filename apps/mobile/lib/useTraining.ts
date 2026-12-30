import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api, ApiError } from './auth';
import { acknowledge, cacheDetail, cachedDetail, cacheList, loadTraining, queueChat, queueWorkout, saveDraft, storeRoutine } from './workouts';
import { mergeExercises, summary, syncBody, type Draft, type Exercise, type HistoryRow, type Pending, type Routine } from './training';

type Library = Awaited<ReturnType<typeof loadTraining>>;

export function useTraining(owner: string) {
  const demo = __DEV__ && owner === 'demo';
  const [data, setData] = useState<Library | null>(null);
  const [error, setError] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [lastSynced, setLastSynced] = useState<number | null>(null);
  const [status, setStatus] = useState('');
  const current = useRef<Library | null>(null);
  const running = useRef(false);
  const again = useRef(false);
  const mounted = useRef(false);
  const update = useCallback((patch: Partial<Library>) => {
    if (!mounted.current || !current.current) return;
    current.current = { ...current.current, ...patch };
    setData(current.current);
  }, []);

  const sync = useCallback(async () => {
    if (demo || !current.current || !mounted.current) return;
    if (running.current) { again.current = true; return; }
    running.current = true;
    setSyncing(true);
    setStatus('');
    async function request(path: string, body?: unknown) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), body ? 45000 : 12000);
      try {
        return await api(path, { signal: controller.signal, ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}) }, owner);
      } finally { clearTimeout(timer); }
    }
    try {
      do {
        again.current = false;
        let issue = '';
        const blocked = new Set<string>();
        // Register only names in this snapshot. New messages arriving while we wait
        // set "again" and will be sent after their own exercises are registered.
        const snapshot = current.current;
        for (const exercise of snapshot.exercises) {
          if (!mounted.current) return;
          if (exercise.verification !== 'pending') continue;
          const saved: Exercise = await request('/workouts/exercises', { label: exercise.label });
          if (saved.id !== exercise.id) throw new Error('Mismatched exercise');
          update({ exercises: mergeExercises(current.current.exercises, [saved]) });
        }
        for (const item of snapshot.pending) {
          if (!mounted.current) return;
          // A later chat revision depends on all earlier writes for that session.
          if (blocked.has(item.id)) continue;
          try {
            const { revision } = await request('/workouts/sync', syncBody(item));
            const history = [summary(item, revision), ...current.current.history.filter(row => row.id !== item.id)]
              .sort((a, b) => Date.parse(b.started_at) - Date.parse(a.started_at)).slice(0, 100);
            await acknowledge(owner, item, revision, history);
            update({ history, pending: current.current.pending.filter(row => row.operationId !== item.operationId) });
          } catch (e) {
            if (!(e instanceof ApiError)) throw e;
            blocked.add(item.id);
            issue = e.status === 409 ? 'A workout changed elsewhere. Your local copy is safe.'
              : e.status === 401 ? 'Sign in again to sync.' : 'Some workouts could not sync. Try again.';
          }
        }
        if (!mounted.current) return;
        const [history, exercises]: [HistoryRow[], Exercise[]] = await Promise.all([request('/workouts'), request('/workouts/exercises')]);
        await cacheList(owner, 'history', history);
        await cacheList(owner, 'exercises', exercises);
        update({ history, exercises: mergeExercises(current.current.exercises, exercises) });
        setStatus(issue);
        if (!issue && !current.current.pending.length) setLastSynced(Date.now());
      } while (again.current && mounted.current);
    } catch (e) {
      setStatus(e instanceof ApiError && e.status === 401 ? 'Sign in again to sync.'
        : e instanceof ApiError && e.status === 503 ? 'The cloud service is unavailable. Try again in a moment.'
        : 'Check your connection and retry.');
    } finally {
      running.current = false;
      setSyncing(false);
    }
  }, [demo, owner, update]);

  useEffect(() => {
    mounted.current = true;
    let active = true;
    loadTraining(owner).then(saved => {
      if (!active) return;
      current.current = saved;
      setData(current.current);
      void sync();
    }).catch(() => setError('Couldn’t open your encrypted workout log. Reopen the app to retry.'));
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void sync(); });
    return () => { mounted.current = false; active = false; sub.remove(); };
  }, [demo, owner, sync]);

  function edit(draft: Draft | null) {
    update({ draft });
    setError('');
    saveDraft(owner, draft).catch(() => setError('Couldn’t save this change. Keep the app open and try again.'));
  }

  async function finish(item: Pending) {
    await queueWorkout(owner, item);
    update({ draft: null, pending: [...current.current!.pending, item] });
    setError('');
    void sync();
  }

  async function send(item: Pending, created?: Exercise) {
    await queueChat(owner, item, created);
    const saved = current.current!;
    update({ chat: item, pending: [...saved.pending, item],
      exercises: created ? mergeExercises(saved.exercises, [created]) : saved.exercises });
    void sync();
  }

  async function routine(name: string, moves: Routine['moves'] | null) {
    const saved = moves && { name, moves };
    await storeRoutine(owner, name, saved);
    const routines = current.current!.routines.filter(r => r.name.toLowerCase() !== name.toLowerCase());
    if (saved) routines.push(saved);
    update({ routines: routines.sort((a,b) => a.name.localeCompare(b.name)) });
  }

  async function detail(row: HistoryRow) {
    const local = current.current?.pending.slice().reverse().find(item => item.id === row.id);
    if (local) return local;
    if (demo) throw new Error('Demo workout unavailable');
    const cached = await cachedDetail(owner, row);
    if (cached) return cached;
    const result = await api('/workouts/' + row.id, {}, owner);
    await cacheDetail(owner, result, result.revision);
    return result;
  }

  return { data, demo, error, status, syncing, lastSynced, sync, edit, finish, send, routine, detail };
}
