import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import { api } from './auth';
import { clearDraft, loadDraft, newDraft, PAUSED_BENCH_ID, saveDraft, WorkoutDraft } from './workouts';

type HistoryRow = { id: string; local_day: string; set_count: number; revision: number };
const ink = '#eaf4ef', muted = '#adc1bb', action = '#bdec78';

export function WorkoutPanel({ ownerId }: { ownerId: string }) {
  const [draft, setDraft] = useState<WorkoutDraft | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [message, setMessage] = useState('Loading your workout draft…');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    loadDraft(ownerId).then((saved) => {
      if (mounted) { setDraft(saved ?? newDraft()); setMessage(saved ? 'Recovered your saved draft.' : 'Ready to log a workout, even offline.'); }
    }).catch((error) => { if (mounted) setMessage(error instanceof Error ? error.message : 'Could not open encrypted draft'); });
    api('/workouts').then((rows: HistoryRow[]) => { if (mounted) setHistory(rows); }).catch(() => {});
    return () => { mounted = false; };
  }, [ownerId]);

  useEffect(() => {
    if (!draft) return;
    saveDraft(ownerId, draft).catch((error) => setMessage(error instanceof Error ? error.message : 'Could not save draft'));
  }, [draft, ownerId]);

  function editSet(index: number, field: 'reps' | 'loadKg', value: string) {
    setDraft((old) => old && ({ ...old, operationId: Crypto.randomUUID(), endedAt: null,
      sets: old.sets.map((set, i) => i === index ? { ...set, [field]: value } : set) }));
  }

  async function finish() {
    if (!draft || busy) return;
    const sets = draft.sets.map((set) => ({ reps: Number(set.reps), loadG: Math.round(Number(set.loadKg) * 1000) }));
    if (draft.sets.some((set) => !/^\d+$/.test(set.reps.trim()) || !/^\d+(?:\.\d{1,3})?$/.test(set.loadKg.trim())) ||
      sets.some((set) => !Number.isInteger(set.reps) || set.reps < 1 || set.reps > 1000 || set.loadG < 0 || set.loadG > 2_000_000)) {
      setMessage('Enter 1–1000 reps and a weight from 0–2000 kg, with up to three decimal places.');
      return;
    }
    setBusy(true);
    const ready = { ...draft, endedAt: draft.endedAt ?? new Date().toISOString() };
    let savedLocally = false;
    try {
      await saveDraft(ownerId, ready);
      savedLocally = true;
      await api('/workouts/sync', { method: 'POST', body: JSON.stringify({
        sessionId: ready.sessionId, operationId: ready.operationId, baseRevision: 0,
        startedAt: ready.startedAt, endedAt: ready.endedAt, sourceZone: ready.sourceZone,
        state: 'completed', moves: [{ variationId: PAUSED_BENCH_ID, sets }],
      }) });
      await clearDraft(ownerId);
      setDraft(newDraft());
      setMessage('Workout saved to your history.');
      try {
        setHistory(await api('/workouts'));
      } catch {
        setMessage('Workout saved. Reopen the app to refresh your history.');
      }
    } catch (error) {
      if (savedLocally) {
        setDraft(ready);
        const status = error instanceof Error && /^API (\d{3})/.exec(error.message);
        setMessage(status
          ? `Draft saved on this device. Sync failed (HTTP ${status[1]}).`
          : 'Draft saved on this device. Retry sync when connected.');
      } else {
        setMessage('Could not save this workout on the device. Keep the app open and try again.');
      }
    } finally { setBusy(false); }
  }

  if (!draft) return <Text style={{ color: muted, marginTop: 20 }}>{message}</Text>;
  return <View style={{ marginTop: 28 }}>
    <Text style={{ color: ink, fontSize: 24, fontWeight: '700', marginBottom: 4 }}>Workout</Text>
    <Text style={{ color: muted, marginBottom: 14 }}>Paused barbell bench press · weight in kg</Text>
    {draft.sets.map((set, index) => <View key={index} style={{ flexDirection: 'row', gap: 8, marginBottom: 8, alignItems: 'center' }}>
      <Text style={{ color: ink, width: 42 }}>Set {index + 1}</Text>
      <TextInput accessibilityLabel={`Set ${index + 1} reps`} keyboardType="number-pad" value={set.reps} onChangeText={(value) => editSet(index, 'reps', value)} placeholder="Reps" placeholderTextColor={muted}
        style={{ flex: 1, color: ink, borderColor: muted, borderWidth: 1, borderRadius: 8, padding: 10 }} />
      <TextInput accessibilityLabel={`Set ${index + 1} kilograms`} keyboardType="decimal-pad" value={set.loadKg} onChangeText={(value) => editSet(index, 'loadKg', value)} placeholder="kg" placeholderTextColor={muted}
        style={{ flex: 1, color: ink, borderColor: muted, borderWidth: 1, borderRadius: 8, padding: 10 }} />
    </View>)}
    <Pressable accessibilityRole="button" onPress={() => setDraft((old) => old && ({ ...old, operationId: Crypto.randomUUID(), endedAt: null, sets: [...old.sets, { reps: '5', loadKg: '0' }] }))}
      style={{ padding: 12, marginBottom: 8 }}><Text style={{ color: action, textAlign: 'center' }}>Add set</Text></Pressable>
    {draft.sets.length > 1 && <Pressable accessibilityRole="button" onPress={() => setDraft((old) => old && ({ ...old, operationId: Crypto.randomUUID(), endedAt: null, sets: old.sets.slice(0, -1) }))}
      style={{ padding: 8, marginBottom: 8 }}><Text style={{ color: muted, textAlign: 'center' }}>Remove last set</Text></Pressable>}
    <Pressable accessibilityRole="button" disabled={busy} onPress={finish} style={{ backgroundColor: action, borderRadius: 9, padding: 15, marginBottom: 12 }}>
      <Text style={{ color: '#102c30', fontWeight: '700', textAlign: 'center' }}>{draft.endedAt ? 'Retry sync' : 'Finish workout'}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => Alert.alert('Discard this draft?', 'This removes the unsynced workout from this device.', [
      { text: 'Keep draft', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { setDraft(newDraft()); setMessage('Started a new workout draft.'); } },
    ])} style={{ padding: 10, marginBottom: 8 }}><Text style={{ color: muted, textAlign: 'center' }}>Start a new workout</Text></Pressable>
    {busy && <ActivityIndicator color={action} />}
    <Text accessibilityRole="alert" style={{ color: muted, marginBottom: 24 }}>{message}</Text>
    <Text style={{ color: ink, fontSize: 20, fontWeight: '700', marginBottom: 8 }}>Recent workouts</Text>
    {history.length === 0 ? <Text style={{ color: muted }}>Synced workouts appear here.</Text> : history.map((item) =>
      <Text key={item.id} style={{ color: muted, marginBottom: 7 }}>{item.local_day} · {item.set_count} sets</Text>)}
  </View>;
}
