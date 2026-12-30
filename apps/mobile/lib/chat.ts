import { numbers, summary, type Exercise, type FinishedMove, type Pending } from './training';
import { exerciseKey, exerciseSeed, exerciseUUID, validExerciseName } from '../../api/src/exerciseName';

const aliases: Record<string, string> = {
  bench: 'Barbell bench press', 'bench press': 'Barbell bench press', 'paused bench': 'Paused barbell bench press',
  squat: 'Barbell back squat', deadlift: 'Conventional deadlift', rdl: 'Romanian deadlift',
  ohp: 'Barbell overhead press', 'shoulder press': 'Barbell overhead press', 'barbell row': 'Bent-over barbell row',
  'lat pull down': 'Lat pulldown', 'leg curl': 'Seated leg curl', 'cable row': 'Seated cable row',
  'bicep curl': 'Barbell curl', 'biceps curl': 'Barbell curl', 'tricep pushdown': 'Cable triceps pushdown',
};

function normalize(text: string) {
  return exerciseKey(text).replace(/(push up|pull up|chin up|pushup|pullup|press|curl|squat|deadlift|row|thrust|extension|pulldown|pushdown|raise|fly|dip|lunge)(es|s)$/, '$1');
}

class NewExercise extends Error {
  constructor(readonly label: string) { super('New exercise: ' + label); }
}

function matchExercise(input: string, exercises: Exercise[]): Exercise {
  const key = normalize(input);
  const exact = exercises.find(e => normalize(e.label).replaceAll(' ', '') === key.replaceAll(' ', ''));
  if (exact) return exact;
  const alias = Object.hasOwn(aliases, key) && exercises.find(e => e.label === aliases[key]);
  if (alias) return alias;
  const matches = exercises.filter(e => key.split(' ').every(word => normalize(e.label).split(' ').includes(word)));
  if (matches.length > 1 && !key.includes(' ')) throw new Error('Which exercise? Try ' + matches.slice(0, 2).map(e => e.label).join(' or ') + '.');
  if (!validExerciseName(input)) throw new Error('Use an exercise name up to 100 characters.');
  throw new NewExercise(input.charAt(0).toUpperCase() + input.slice(1));
}

const example = 'Try “Leg press 130kg 12 reps” or “Push-ups 12 reps”.';

export function parseMessage(text: string, exercises: Exercise[], previous?: FinishedMove): FinishedMove {
  const line = text.trim().replace(/[.!]$/, '').replace(/(\d),(\d)/g, '$1.$2')
    .replace(/[,;:]/g, ' ').replace(/\s+/g, ' ').replace(/^(?:i (?:did|lifted)|log|add) /i, '');
  const last = previous?.sets[previous.sets.length - 1];
  if (previous && last && /^(?:again|same|repeat|same again)$/i.test(line)) return { ...previous, sets: [last] };

  // Only a reps-only follow-up inherits the load. Never assume a weight for a named exercise.
  const follow = /^(\d+)\s*reps?$/i.exec(line);
  if (follow && previous && last) {
    return { ...previous, sets: [numbers({ reps: follow[1], loadKg: String(last.loadG / 1000), done: true })] };
  }
  const load = /^(.*?)(\d+(?:\.\d+)?)\s*(?:kgs?|kilograms?)\s*(.*)$/i.exec(line);
  const bodyweight = load ? null : /^(.+?)\s+(\d+\s*reps?|\d+\s*[x×]\s*\d+(?:\s*reps?)?)$/i.exec(line);
  if (!load && !bodyweight) throw new Error(example);
  const name = (load ? load[1] : bodyweight![1]).trim();
  if (/[-+.]$|(?:^|[\s\d])(?:kgs?|lbs?|kilograms?|pounds?)\b/i.test(name)
    || (bodyweight && /\s\d+$/.test(name))) throw new Error(example);
  const loadKg = load ? load[2] : '0';
  const rest = load ? load[3] : bodyweight![2];
  const targets = /^(?:for\s+|[x×]\s*)?(?:(\d+)\s*(?:sets?\s*(?:of\s+)?|[x×]\s*))?(\d+)\s*(?:reps?)?$/i.exec(rest);
  if (!targets) throw new Error(example);
  const [, count, reps] = targets;
  const n = Number(count ?? 1);
  if (n < 1 || n > 30) throw new Error('Enter between 1 and 30 sets.');
  const set = numbers({ reps, loadKg, done: true });
  const exercise = name ? matchExercise(name, exercises) : previous && { id: previous.variationId, label: previous.label };
  if (!exercise) throw new Error(example);
  return { variationId: exercise.id, label: exercise.label, sets: Array.from({ length: n }, () => ({ ...set })) };
}

export async function prepareMessage(text: string, exercises: Exercise[], previous: FinishedMove | undefined,
  owner: string, digest: (seed: string) => Promise<string>): Promise<{ entry: FinishedMove; created?: Exercise }> {
  try { return { entry: parseMessage(text, exercises, previous) }; }
  catch (error) {
    if (!(error instanceof NewExercise)) throw error;
    const id = exerciseUUID(await digest(exerciseSeed(owner, error.label)));
    const created: Exercise = { id, label: error.label, verification: owner === 'demo' ? 'local' : 'pending' };
    return { entry: parseMessage(text, [...exercises, created], previous), created };
  }
}

export function localDay(now: Date) {
  return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
}

export function todaysLog(saved: Pending | null, now: Date) {
  return saved && summary(saved, 0).local_day === localDay(now) ? saved : null;
}

export type Correction = { operationId: string; move: number; set: number };

export function chatRevision(previous: Pending | null, entry: FinishedMove, now: Date, uuid: () => string, correction?: Correction): Pending {
  let current = todaysLog(previous, now);
  let moves = current?.moves.slice() ?? [];
  const last = moves[moves.length - 1];
  if (correction) {
    const target = moves[correction.move];
    if (current?.operationId !== correction.operationId || !target?.sets[correction.set])
      throw new Error('The log changed. Select the set again.');
    if (entry.sets.length !== 1 || target.variationId !== entry.variationId)
      throw new Error('Enter one set of ' + target.label + ' to update it.');
    const sets = target.sets.slice();
    sets[correction.set] = entry.sets[0];
    moves[correction.move] = { ...target, sets };
  } else if (last?.variationId === entry.variationId && last.sets.length + entry.sets.length <= 30) {
    moves[moves.length - 1] = { ...last, sets: [...last.sets, ...entry.sets] };
  } else {
    // Start a second block on the same day if the API's per-session limit is reached.
    if (moves.length === 20) { current = null; moves = []; }
    moves.push(entry);
  }
  const timestamp = current?.started_at ?? now.toISOString();
  return {
    id: current?.id ?? uuid(), operationId: uuid(), baseRevision: current ? (current.baseRevision ?? 0) + 1 : 0,
    started_at: timestamp, ended_at: timestamp,
    source_zone: current?.source_zone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC', moves,
  };
}
