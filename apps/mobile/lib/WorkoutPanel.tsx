import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, Pressable, ScrollView, StatusBar, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { Brand, Field, Link, Notice, Primary, s } from './AuthUI';
import { Editor, ExercisePicker, WorkoutBar, styles } from './WorkoutEditor';
import { complete, duration, repeat, starterRoutine, targets, timeline, type Detail, type HistoryRow, type Move } from './training';
import { useTraining } from './useTraining';

const tabs = ['Workout', 'Routines', 'History'] as const;
type Tab = typeof tabs[number];

function sessionLabel(row: HistoryRow) {
  const date = new Date(row.local_day + 'T00:00:00Z').toLocaleDateString(undefined, {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
  });
  if (!row.source_zone) return date;
  const time = new Date(row.started_at).toLocaleTimeString(undefined, {
    timeZone: row.source_zone, hour: '2-digit', minute: '2-digit',
  });
  return date + '  ·  ' + time;
}

function Preview({ moves }: { moves: Move[] }) {
  return <>{moves.map((m,i) => <View key={i} style={styles.rule}>
    <Text style={s.label}>{m.label}</Text>
    <Text style={s.body}>{m.sets.map(set => (set.loadKg || '–') + ' kg × ' + (set.reps || '–')).join('   ·   ')}</Text>
  </View>)}</>;
}

export function WorkoutPanel({ ownerId, exit, exiting, message }: {
  ownerId: string; exit: () => void; exiting?: boolean; message?: string;
}) {
  const log = useTraining(ownerId);
  const [tab, setTab] = useState<Tab>('Workout');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const revealExercise = useRef(false);
  function switchTab(next: Tab) {
    Keyboard.dismiss();
    setTab(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  const [picker, setPicker] = useState(false);
  const [naming, setNaming] = useState<Move[] | null>(null);
  const [name, setName] = useState('');
  const [expanded, setExpanded] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  async function run(action: () => Promise<void>, message: string) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try { await action(); }
    catch { Alert.alert('Couldn’t complete that', message); }
    finally { locked.current = false; setBusy(false); }
  }
  const { data, edit, demo } = log;
  const rows = useMemo(() => timeline(data?.pending ?? [], data?.history ?? []), [data?.pending, data?.history]);
  const header = <Brand action={<Link title={demo ? 'Exit demo' : 'Sign out'} disabled={busy || exiting} onPress={exit} />} />;
  if (!data) return <SafeAreaView style={styles.screen}>{header}
    {log.error ? <Notice message={log.error} /> : <ActivityIndicator color="#c1f57b" />}
  </SafeAreaView>;
  const { draft, pending, exercises, routines } = data;
  const starter = !draft && !rows.length && !routines.length ? starterRoutine(exercises) : [];

  function start(moves: Move[]) {
    if (draft) return Alert.alert('Workout in progress', 'Finish or discard your current workout before starting another.');
    edit({ sessionId: Crypto.randomUUID(), startedAt: new Date().toISOString(),
      sourceZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', restUntil: null, moves: targets(moves) });
    setExpanded(null);
    switchTab('Workout');
  }

  function finish() {
    if (!draft) return;
    if (draft.moves.some(move => move.sets.filter(set => set.done).length > 30))
      return Alert.alert('Too many sets', 'Keep up to 30 checked sets per exercise.');
    const elapsed = Date.now() - Date.parse(draft.startedAt);
    if (elapsed < 0 || elapsed > 86_400_000) {
      return Alert.alert('Check your start time', 'Workouts can last up to 24 hours. Reset the start time to now and keep your sets?',
        [{ text: 'Cancel' }, { text: 'Reset time', onPress: () => edit({ ...draft, startedAt: new Date().toISOString(), restUntil: null }) }]);
    }
    try {
      const item = complete(draft, Crypto.randomUUID(), new Date().toISOString());
      const submit = () => run(async () => {
        await log.finish(item);
        setExpanded(item);
        switchTab('History');
      }, 'Your workout is still open. Check your device storage and try again.');
      const skipped = draft.moves.flatMap(m => m.sets).filter(entry => !entry.done).length;
      if (skipped) Alert.alert('Finish with checked sets only?', skipped === 1 ? 'One unchecked set will be left out.' : skipped + ' unchecked sets will be left out.',
        [{ text: 'Keep editing' }, { text: 'Finish', onPress: submit }]);
      else void submit();
    } catch (e) { Alert.alert('Check your workout', (e as Error).message); }
  }

  function saveRoutine() {
    const title = name.trim();
    if (!naming || !title) return;
    const existing = routines.find(item => item.name.toLowerCase() === title.toLowerCase());
    const apply = () => run(async () => {
      await log.routine(existing?.name ?? title, targets(naming));
      setNaming(null);
      setName('');
      switchTab('Routines');
    }, 'Couldn’t save the routine on this device.');
    if (existing) Alert.alert('Replace “' + existing.name + '”?', 'This updates the saved exercises and targets.',
      [{ text: 'Cancel' }, { text: 'Replace', onPress: apply }]);
    else void apply();
  }

  function show(row: HistoryRow) {
    if (expanded?.id === row.id) return setExpanded(null);
    void run(async () => setExpanded(await log.detail(row)), 'Connect to the internet to download this workout.');
  }
  function details(item: Detail) {
    const moves = repeat(item);
    const grams = item.moves.flatMap(move => move.sets).reduce((sum, set) => sum + set.loadG * set.reps, 0);
    return <>
      <Text style={[s.body, { marginTop: 8 }]}>{(grams / 1000).toLocaleString()} kg lifted  ·  {duration(Date.parse(item.ended_at) - Date.parse(item.started_at))} elapsed</Text>
      <Preview moves={moves} />
      {!draft && <Primary title="Repeat workout" busy={false} onPress={() => start(moves)} />}
      <Link title="Save as routine" onPress={() => setNaming(moves)} />
    </>;
  }

  return <SafeAreaView style={styles.screen}>
    <StatusBar barStyle="light-content" />
    {header}
    <View style={[styles.row, { backgroundColor: '#112f31', borderRadius: 14, padding: 4, marginVertical: 10, gap: 0 }]}>
      {tabs.map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: t === tab }}
        disabled={busy} onPress={() => switchTab(t)} style={{ flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 11, backgroundColor: t === tab ? '#c1f57b' : 'transparent' }}>
        <Text style={[s.link, { fontSize: 14, color: t === tab ? '#0a2022' : '#bad1cd' }]}>{t}</Text>
      </Pressable>)}
    </View>
    <Notice message={log.error || message || ''} />
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
      onContentSizeChange={() => {
        if (!revealExercise.current) return;
        revealExercise.current = false;
        scroll.current?.scrollToEnd();
      }}>
    {!demo && (!!pending.length || !!log.status) && <View style={[styles.row, { marginBottom: 12 }]}>
      <Text style={[s.body, { flex: 1 }]}>{pending.length ? pending.length + ' waiting to sync. ' : ''}{log.status}</Text>
      <Link title={log.syncing ? 'Syncing…' : 'Retry sync'} disabled={log.syncing} onPress={log.sync} />
    </View>}
    {busy && <ActivityIndicator color="#c1f57b" />}
    <View pointerEvents={busy ? 'none' : 'auto'}>
      {draft && tab !== 'Workout' && <View style={[styles.row, styles.card, { paddingVertical: 4 }]}>
        <Text style={[s.body, { flex: 1 }]}>Workout in progress</Text>
        <Link title="Resume" onPress={() => switchTab('Workout')} />
      </View>}
      {tab === 'Workout' && (draft ? <Editor draft={draft} edit={next => edit(next.moves.length ? next : null)}
        pick={() => setPicker(true)} save={() => setNaming(draft.moves)}
        discard={() => Alert.alert('Discard workout?', 'Your current sets will be removed from this device.',
          [{ text: 'Keep workout' }, { text: 'Discard', style: 'destructive', onPress: () => edit(null) }])} />
        : <>
          <View style={styles.hero}>
            <Text style={[styles.caption, { color: '#c1f57b' }]}>{demo ? 'OFFLINE DEMO' : 'STRENGTH TRAINING'}</Text>
            <Text style={[s.title, { marginTop: 12 }]}>Start training</Text>
            <Text style={[s.body, { marginBottom: 12 }]}>Choose an exercise to start logging sets.</Text>
            <Primary title="+ Add exercise" busy={false} onPress={() => setPicker(true)} />
            {!!routines.length && <Link title="Choose a routine" onPress={() => switchTab('Routines')} />}
          </View>
          {!!starter.length && <View style={styles.card}>
            <Text style={styles.caption}>SAMPLE ROUTINE</Text>
            <Text style={[styles.heading, { flex: 0, marginVertical: 12 }]}>Full body</Text>
            {starter.map((move, i) => <View key={move.id} style={[styles.row, { marginBottom: 8 }]}>
              <Text style={[styles.caption, { color: '#c1f57b' }]}>0{i + 1}</Text>
              <Text style={[s.body, { flex: 1 }]}>{move.label}</Text>
            </View>)}
            <Link title="Start sample routine" onPress={() => start(starter)} />
          </View>}
          {!!rows.length && <View style={styles.card}>
            <Text style={styles.caption}>LAST WORKOUT</Text>
            <Text style={[styles.heading, { flex: 0, marginVertical: 12 }]}>{rows[0].first_exercise}{rows[0].move_count > 1 ? '  +' + (rows[0].move_count - 1) : ''}</Text>
            <Text style={s.body}>{sessionLabel(rows[0])}</Text>
            <Link title="Repeat last workout" onPress={() => run(async () => {
              const last = await log.detail(rows[0]);
              start(repeat(last));
            }, 'Connect to download the previous workout.')} />
          </View>}
        </>)}
      {tab === 'Routines' && <>
        <Text style={s.title}>My routines</Text>
        <Text style={[s.body, { marginBottom: 18 }]}>{routines.length ? 'Saved on this device.' : 'Save a workout as a routine to reuse its exercises and targets on this device.'}</Text>
        {!routines.length && <Primary title={draft ? 'Save current workout' : 'Build a workout'} busy={false}
          onPress={() => draft ? setNaming(draft.moves) : setPicker(true)} />}
        {routines.map(r => <View key={r.name} style={styles.card}>
          <View style={styles.row}><Text style={styles.heading}>{r.name}</Text>
            <Link title="Delete" onPress={() => Alert.alert('Delete “' + r.name + '”?', 'Your workout history will stay intact.',
              [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => log.routine(r.name, null), 'Couldn’t delete this routine.') }])} />
          </View>
          <Preview moves={r.moves} />
          {!draft && <Primary title="Start routine" busy={false} onPress={() => start(r.moves)} />}
        </View>)}
      </>}
      {tab === 'History' && <>
        <View style={[styles.row, { marginBottom: 14 }]}>
          <Text style={[s.title, { flex: 1, fontSize: 28 }]}>History</Text>
          {!demo && !pending.length && !log.status && <Link title={log.syncing ? 'Syncing…' : 'Refresh'} onPress={log.sync} disabled={log.syncing} />}
        </View>
        {!pending.length && !rows.length && <Text style={s.body}>Your finished workouts will appear here.</Text>}
        {rows.map(row => <View key={row.id} style={styles.card}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded?.id === row.id }} onPress={() => show(row)}>
            <Text style={styles.caption}>{sessionLabel(row)}  ·  {row.set_count} {row.set_count === 1 ? 'SET' : 'SETS'}{!demo && row.revision === 0 ? '  ·  PENDING' : ''}</Text>
            <View style={[styles.row, { marginTop: 8 }]}>
              <Text style={styles.heading}>{row.first_exercise}{row.move_count > 1 ? '  +' + (row.move_count-1) : ''}</Text>
              <Text style={s.link}>{expanded?.id === row.id ? 'Hide' : 'View'}</Text>
            </View>
          </Pressable>
          {expanded?.id === row.id && details(expanded)}
        </View>)}
      </>}
    </View>
    </ScrollView>
    {draft && tab === 'Workout' && <WorkoutBar draft={draft} edit={edit} finish={finish} busy={busy} />}
    {picker && <ExercisePicker exercises={exercises} close={() => setPicker(false)} select={item => {
      const move = { id: item.id, label: item.label, sets: [{ reps: '', loadKg: '', done: false }] };
      setPicker(false);
      if (draft) {
        revealExercise.current = true;
        edit({ ...draft, moves: [...draft.moves, move] });
      }
      else start([move]);
    }} />}
    {!!naming && <Modal transparent animationType="fade" onRequestClose={() => { if (!busy) { setNaming(null); setName(''); } }}>
      <View style={{ flex: 1, justifyContent: 'center', padding: 22, backgroundColor: '#0009' }}>
        <View style={styles.card}>
          <Field label="Routine name" autoFocus placeholder="Upper body" value={name} maxLength={60} onChangeText={setName} onSubmitEditing={saveRoutine} />
          <Primary title="Save routine" disabled={!name.trim()} busy={busy} onPress={saveRoutine} />
          <Link title="Cancel" disabled={busy} onPress={() => { setNaming(null); setName(''); }} />
        </View>
      </View>
    </Modal>}
  </SafeAreaView>;
}
