export type Exercise = {
  id: string; label: string;
  verification?: 'pending' | 'verified' | 'uncertain' | 'local' | null;
};

export function mergeExercises(local: Exercise[], incoming: Exercise[]) {
  const byId = new Map(local.map(e => [e.id, e]));
  for (const exercise of incoming) byId.set(exercise.id, exercise);
  return [...byId.values()].sort((a, b) => a.label.localeCompare(b.label));
}
export const bench: Exercise = { id: '10000000-0000-4000-8000-000000000002', label: 'Paused barbell bench press' };
// Mirrors the seeded variations. The demo never requests an account's catalogue.
export const demoExercises: Exercise[] = [
  bench.label, 'Barbell back squat', 'Conventional deadlift', 'Barbell overhead press',
  'Bent-over barbell row', 'Romanian deadlift', 'Barbell bench press', 'Lat pulldown',
  'Seated cable row', 'Leg press', 'Leg extension', 'Seated leg curl',
  'Cable triceps pushdown', 'Barbell curl', 'Barbell hip thrust', 'Barbell front squat',
].map((label, i) => ({ label, id: '10000000-0000-4000-8000-' + String(2 * (i + 1)).padStart(12, '0') }))
  .sort((a,b) => a.label.localeCompare(b.label));
export type Entry = { reps: string; loadKg: string; done: boolean };
export type Move = Exercise & { sets: Entry[] };
export type Draft = {
  sessionId: string; startedAt: string; sourceZone: string;
  moves: Move[]; restUntil: number | null;
};
export type FinishedMove = {
  variationId: string; label: string; sets: { reps: number; loadG: number }[];
};
export type Detail = {
  id: string; started_at: string; ended_at: string; source_zone: string; moves: FinishedMove[];
};
export type Pending = Detail & { operationId: string; baseRevision?: number };
export type HistoryRow = {
  id: string; started_at: string; local_day: string; set_count: number;
  ended_at?: string; source_zone?: string;
  // Older local summaries are still usable until the next successful refresh.
  exercise_labels?: string[]; volume_g?: number;
  move_count: number; first_exercise: string; revision: number;
};
export type Routine = { name: string; moves: Move[] };

export function volumeGrams(item: Detail) {
  return item.moves.reduce((total, move) => total + move.sets.reduce((sum, set) => sum + set.loadG * set.reps, 0), 0);
}

export function filterHistory(rows: HistoryRow[], search: string) {
  const terms = search.trim().toLowerCase().split(/\s+/);
  return rows.filter(row => (row.exercise_labels ?? [row.first_exercise]).some(label => {
    const name = label.toLowerCase();
    return terms.every(term => name.includes(term));
  }));
}

export function summary(item: Pending, revision: number): HistoryRow {
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: item.source_zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(item.started_at));
  return { id: item.id, revision, local_day: date, started_at: item.started_at,
    ended_at: item.ended_at, source_zone: item.source_zone,
    volume_g: volumeGrams(item), exercise_labels: [...new Set(item.moves.map(move => move.label))],
    first_exercise: item.moves[0].label, move_count: item.moves.length,
    set_count: item.moves.reduce((sum, move) => sum + move.sets.length, 0) };
}

export function timeline(pending: Pending[], history: HistoryRow[]) {
  // A day can have several unsynced snapshots. Only the latest belongs in the timeline.
  const latest = new Map(pending.map(item => [item.id, item]));
  return [...latest.values()].reverse().map(item => summary(item, 0))
    .concat(history.filter(row => !latest.has(row.id)))
    .sort((a,b) => Date.parse(b.started_at) - Date.parse(a.started_at));
}

export function duration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return (hours ? hours + ':' + String(minutes).padStart(2, '0') : String(minutes))
    + ':' + String(seconds % 60).padStart(2, '0');
}

export function starterRoutine(exercises: Exercise[]): Move[] {
  const labels = ['Barbell back squat', 'Barbell bench press', 'Bent-over barbell row'];
  const exercisesByName = new Map(exercises.map(item => [item.label, item]));
  if (labels.some(label => !exercisesByName.has(label))) return [];
  return labels.map(label => ({
    ...exercisesByName.get(label)!,
    sets: [{ loadKg: '', reps: '', done: false }],
  }));
}

export function targets(moves: Move[]): Move[] {
  return moves.map(({ id, label, sets }) => ({ id, label, sets: sets.map(set => ({ ...set, done: false })) }));
}

export function repeat(detail: Detail): Move[] {
  return detail.moves.map(move => ({
    id: move.variationId, label: move.label,
    sets: move.sets.map(set => ({ reps: String(set.reps), loadKg: String(set.loadG / 1000), done: false })),
  }));
}

export function numbers(entry: Entry) {
  const reps = Number(entry.reps), loadG = Math.round(Number(entry.loadKg) * 1000);
  if (!/^\d+$/.test(entry.reps.trim()) || !/^\d+(?:\.\d{1,3})?$/.test(entry.loadKg.trim())
      || reps < 1 || reps > 1000 || loadG > 2_000_000) {
    throw new Error('Enter 1–1000 reps and 0–2000 kg with up to three decimal places.');
  }
  return { reps, loadG };
}

export function complete(draft: Draft, operationId: string, endedAt: string): Pending {
  const moves = draft.moves.map(move => ({
    variationId: move.id, label: move.label, sets: move.sets.filter(set => set.done).map(numbers),
  })).filter(move => move.sets.length);
  if (!moves.length) throw new Error('Check off at least one set before finishing.');
  const elapsed = Date.parse(endedAt) - Date.parse(draft.startedAt);
  if (elapsed < 0 || elapsed > 86_400_000) throw new Error('This draft is outside the 24-hour limit. Reset the start time to keep your sets.');
  return { id: draft.sessionId, operationId, started_at: draft.startedAt, ended_at: endedAt, source_zone: draft.sourceZone, moves };
}

export function syncBody(item: Pending) {
  return {
    sessionId: item.id, operationId: item.operationId, baseRevision: item.baseRevision ?? 0,
    startedAt: item.started_at, endedAt: item.ended_at, sourceZone: item.source_zone,
    state: 'completed', moves: item.moves.map(({ variationId, sets }) => ({ variationId, sets })),
  };
}

// Preserve the original IDs, timestamps and request shape for a previously attempted sync.
type Legacy = Omit<Draft, 'moves' | 'restUntil'> & {
  operationId: string; endedAt: string | null; sets: Omit<Entry, 'done'>[];
};
export function restore(value: Draft | Legacy): Draft | Pending {
  if ('moves' in value) return value;
  const { sessionId, startedAt, sourceZone, endedAt, operationId, sets } = value;
  const draft = { sessionId, startedAt, sourceZone, restUntil: null,
    moves: [{ ...bench, sets: sets.map(set => ({ ...set, done: !!endedAt })) }] };
  // Old clients could attempt an overlong session. Keep it editable instead of
  // failing to open the entire log or queueing a request the API will reject.
  if (!endedAt || Date.parse(endedAt) - Date.parse(startedAt) > 86_400_000 || sets.length > 30) return draft;
  return complete(draft, operationId, endedAt);
}
