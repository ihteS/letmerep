import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { chatRevision, localDay, parseMessage, prepareMessage } from '../../mobile/lib/chat.js';
import { demoExercises, mergeExercises, syncBody, timeline, volumeGrams } from '../../mobile/lib/training.js';

const digest = async (seed: string) => createHash('sha256').update(seed).digest('hex');

test('chat creates a private exercise once, reuses it offline and preserves it on refresh', async () => {
  const owner = randomUUID();
  const text = 'Bulgarian split squat 25kg 10 reps';
  const first = await prepareMessage(text, demoExercises, undefined, owner, digest);
  assert.ok(first.created);
  assert.equal(first.created.verification, 'pending');
  assert.equal(first.entry.variationId, first.created.id);
  const local = mergeExercises([first.created], demoExercises);
  const next = await prepareMessage('BULGARIAN split-squats 30kg 8', local, undefined, owner, digest);
  assert.equal(next.created, undefined);
  assert.equal(next.entry.variationId, first.created.id);
  const refreshed = mergeExercises(local, [{ ...first.created, verification: 'verified' }]);
  assert.equal(refreshed.length, demoExercises.length + 1);
  assert.equal(refreshed.find(e => e.id === first.created?.id)?.verification, 'verified');
  assert.notEqual((await prepareMessage(text, demoExercises, undefined, randomUUID(), digest)).entry.variationId, first.created.id);
  assert.equal((await prepareMessage(text.toUpperCase(), demoExercises, undefined, owner, digest)).entry.variationId, first.created.id);
});

test('new names support bodyweight and equipment variations without saving malformed sets', async () => {
  const prepare = (text: string) => prepareMessage(text, demoExercises, undefined, 'demo', digest);
  const push = await prepare('Push-ups 15 reps');
  assert.equal(push.created?.verification, 'local');
  assert.deepEqual(push.entry.sets, [{ loadG: 0, reps: 15 }]);
  assert.equal((await prepare('45° back extension 12.5kg 3x10')).entry.label, '45° back extension');
  assert.equal((await prepare("Farmer’s carry 24kg 6 reps")).entry.label, "Farmer’s carry");
  assert.equal((await prepare('Bench 50kg 8')).created, undefined);
  for (const text of ['Push-ups -5kg 8', 'Press 20lbs 8 reps', 'Jump 0 reps', 'Fly 30kg', 'Fly 30kg 20.5 reps']) {
    await assert.rejects(prepare(text));
  }
});

test('messages match the catalogue, convert kilograms to grams and support follow-ups', () => {
  const first = parseMessage('Leg press 130kg 12 reps', demoExercises);
  assert.equal(first.label, 'Leg press');
  assert.deepEqual(parseMessage('legpress130kg x 12', demoExercises), first);
  assert.deepEqual(first.sets, [{ loadG: 130000, reps: 12 }]);
  assert.deepEqual(parseMessage('10 reps', demoExercises, first).sets, [{ loadG: 130000, reps: 10 }]);
  assert.deepEqual(parseMessage('again', demoExercises, first), first);
  assert.deepEqual(parseMessage('125.5 kg x 8', demoExercises, first).sets, [{ loadG: 125500, reps: 8 }]);
  const bench = parseMessage('BENCH 62,5 kg 3×8', demoExercises);
  assert.equal(bench.label, 'Barbell bench press');
  assert.equal(bench.sets.length, 3);
  assert.deepEqual(bench.sets[0], { loadG: 62500, reps: 8 });
  assert.equal(parseMessage('I did squats 75kg for 10 reps.', demoExercises).label, 'Barbell back squat');
  for (const message of ['press 10kg 6', 'unlisted 50kg 8', 'Leg press 130kg', 'leg press -10kg 8',
    'bench 3kg 0', 'bench 2001kg 8', 'bench 60kg 31x8', 'bench 3kg 8.5 reps', '12 reps', 'again']) {
    assert.throws(() => parseMessage(message, demoExercises), Error, message);
  }
});

test('a day has one visible snapshot while retries, edits and midnight preserve earlier entries', () => {
  const today = new Date(2025, 11, 31, 23, 56);
  const first = chatRevision(null, parseMessage('Leg press 130kg 12 reps', demoExercises), today, randomUUID);
  assert.equal(volumeGrams(first), 1560000);
  const original = syncBody(first);
  const next = chatRevision(first, parseMessage('10 reps', demoExercises, first.moves[0]), today, randomUUID);
  const edit = { operationId: next.operationId, move: 0, set: 1 };
  const replacement = parseMessage('leg press 125 kg 8', demoExercises);
  const corrected = chatRevision(next, replacement, today, randomUUID, edit);
  assert.deepEqual(syncBody(first), original);
  assert.equal(syncBody(corrected).baseRevision, 2);
  assert.equal(next.moves[0].sets[1].reps, 10);
  assert.equal(volumeGrams(corrected), 2560000);
  const pending = [first, next, corrected];
  const rows = timeline(pending, []);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].set_count, 2);
  assert.equal(rows[0].local_day, localDay(today));
  assert.throws(() => chatRevision(corrected, replacement, today, randomUUID, edit));
  const tomorrow = new Date(2026, 0, 1, 0, 1);
  const fresh = chatRevision(corrected, replacement, tomorrow, randomUUID);
  assert.notEqual(fresh.id, corrected.id);
  assert.equal(fresh.baseRevision, 0);
  assert.equal(timeline([...pending, fresh], []).length, 2);
});
