import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Modal, Pressable, ScrollView, StatusBar, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Navigation, SampleRoutine, type Tab } from './WorkoutHome';
import { WorkoutChat } from './WorkoutChat';
import { colors, Reveal } from './theme';
import * as Crypto from 'expo-crypto';
import { Brand, Field, IconButton, Link, Notice, Primary, s } from './AuthUI';
import { Editor, ExercisePicker, WorkoutBar, styles } from './WorkoutEditor';
import { complete, filterHistory, repeat, starterRoutine, targets, timeline, type Detail, type HistoryRow, type Move } from './training';
import { useTraining } from './useTraining';

function WorkoutStats({ row }: { row: HistoryRow }) {
  const stats = [
    { label: 'Sets', value: row.set_count },
    { label: 'Volume', value: row.volume_g == null ? null : (row.volume_g / 1000).toLocaleString() + ' kg' },
    { label: 'Exercises', value: row.move_count },
  ];
  return <View style={[styles.row, { marginVertical: 14, gap: 0 }]}>
    {stats.map(({ label, value }, i) => value != null && <View key={label} style={{ flex: 1, alignItems: 'center',
      borderLeftWidth: i ? 1 : 0, borderColor: colors.line, paddingHorizontal: 4, gap: 4 }}>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.stat}>{value}</Text>
      <Text style={styles.caption}>{label}</Text>
    </View>)}
  </View>;
}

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

function SyncStatus({ log, count }: { log: ReturnType<typeof useTraining>; count: number }) {
  const { syncing, status, lastSynced, sync } = log;
  const retry = !!status || count > 0;
  const label = syncing ? 'Syncing workouts…' : count ? count + (count === 1 ? ' workout waiting to sync' : ' workouts waiting to sync')
    : status ? 'Showing saved history' : lastSynced ? 'Synced at ' + new Date(lastSynced).toLocaleTimeString(undefined, {
      hour: '2-digit', minute: '2-digit',
    }) : 'Checking saved history…';
  return <View style={[styles.row, styles.card, { paddingVertical: 5 }]}>
    {syncing ? <ActivityIndicator size="small" color={colors.ink} /> :
      <Ionicons name={retry ? 'cloud-offline-outline' : 'cloud-done-outline'} color={colors.muted} size={20} />}
    <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
      <Text style={[s.label, { marginBottom: 0 }]}>{label}</Text>
      {!!status && <Text style={s.body}>{status}</Text>}
    </View>
    {!syncing && <Link title={retry ? 'Retry sync' : 'Refresh'} onPress={sync} />}
  </View>;
}

export function WorkoutPanel({ ownerId, exit, exiting, message }: {
  ownerId: string; exit: () => void; exiting?: boolean; message?: string;
}) {
  const log = useTraining(ownerId);
  const [day, setDay] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('Workout');
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const revealExercise = useRef(false);
  function switchTab(next: Tab, date: string | null = null) {
    if (next !== 'History') setSearch(null);
    setDay(date);
    Keyboard.dismiss();
    setTab(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  }
  const [editing, setEditing] = useState(false);
  const [picker, setPicker] = useState(false);
  const [naming, setNaming] = useState<Move[] | null>(null);
  const [name, setName] = useState('');
  const [expanded, setExpanded] = useState<Detail | null>(null);
  const [search, setSearch] = useState<string | null>(null);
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
  const visibleRows = useMemo(() => {
    const sessions = day ? rows.filter(row => row.local_day === day) : rows;
    return search ? filterHistory(sessions, search) : sessions;
  }, [day, rows, search]);
  function leave() {
    if (demo) return exit();
    const waiting = data?.pending.length;
    Alert.alert('Sign out of LetMeRep?', waiting
      ? 'You have workouts waiting to sync. Sign back into this account on this device to upload them.'
      : 'Your drafts and routines will stay on this device for your next sign-in.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', onPress: exit }]);
  }
  const header = <Brand action={demo ? <Link title="Exit demo" disabled={busy} onPress={leave} />
    : <IconButton label={exiting ? 'Signing out…' : 'Sign out'} icon="log-out-outline" disabled={busy || exiting} onPress={leave} />} />;
  if (!data) return <SafeAreaView style={styles.screen}><StatusBar barStyle="dark-content" />{header}
    {log.error ? <Notice message={log.error} /> : <ActivityIndicator color={colors.ink} />}
  </SafeAreaView>;
  const { draft, pending, exercises, routines } = data;
  const waiting = new Set(pending.map(item => item.id)).size;
  const starter = !draft && !routines.length ? starterRoutine(exercises) : [];

  function start(moves: Move[]) {
    if (draft) return Alert.alert('Saved draft', 'Finish or discard your current workout before starting another.');
    edit({ sessionId: Crypto.randomUUID(), startedAt: new Date().toISOString(),
      sourceZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', restUntil: null, moves: targets(moves) });
    setExpanded(null);
    setEditing(true);
    switchTab('Workout');
  }

  function finish() {
    if (!draft) return;
    if (draft.moves.some(move => move.sets.filter(set => set.done).length > 30))
      return Alert.alert('Too many sets', 'Keep up to 30 checked sets per exercise.');
    try {
      const item = complete(draft, Crypto.randomUUID(), draft.startedAt);
      const submit = () => run(async () => {
        await log.finish(item);
        setSearch(null);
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
    return <>
      <Preview moves={moves} />
      {!draft && <Primary icon="repeat-outline" title="Repeat workout" onPress={() => start(moves)} />}
      <Link icon="bookmark-outline" title="Save as routine" onPress={() => setNaming(moves)} />
    </>;
  }

  const chatting = tab === 'Workout' && !(draft && editing);
  const resume = () => { setEditing(true); switchTab('Workout'); };

  return <SafeAreaView edges={['top', 'left', 'right']} style={styles.screen}>
    <StatusBar barStyle="dark-content" />
    {header}
    {busy && !naming && <ActivityIndicator style={{ position: 'absolute', top: '50%', alignSelf: 'center', zIndex: 1 }} color={colors.ink} />}
    <Notice message={log.error || message || ''} />
    <View style={{ flex: 1, display: chatting ? 'flex' : 'none' }}>
    <WorkoutChat owner={ownerId} chat={data.chat} exercises={exercises} rows={rows} send={async (item, created) => {
      await log.send(item, created);
      if (expanded?.id === item.id) setExpanded(item);
    }} offline={!demo && !!log.status && pending.some(item => item.id === data.chat?.id)}
      history={date => switchTab('History', date)} resume={draft ? resume : undefined} />
    </View>
    {!chatting && <ScrollView ref={scroll} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }}
      onContentSizeChange={() => {
        if (!revealExercise.current) return;
        revealExercise.current = false;
        scroll.current?.scrollToEnd();
      }}>
    {!demo && tab !== 'History' && (!!waiting || !!log.status) && <SyncStatus log={log} count={waiting} />}

    <View pointerEvents={busy ? 'none' : 'auto'}>
    <Reveal key={tab + (draft ? '-active' : '')}>
      {draft && tab !== 'Workout' && <View style={[styles.row, styles.card, { paddingVertical: 4 }]}>
        <Text style={[s.body, { flex: 1 }]}>Workout in progress</Text>
        <Link title="Resume" onPress={resume} />
      </View>}
      {tab === 'Workout' && draft && <>
        <Link icon="arrow-back" title="Back to chat" onPress={() => { Keyboard.dismiss(); setEditing(false); }} />
        <Editor draft={draft} edit={next => edit(next.moves.length ? next : null)}
        pick={() => setPicker(true)} save={() => setNaming(draft.moves)}
        discard={() => Alert.alert('Discard workout?', 'Your current sets will be removed from this device.',
          [{ text: 'Keep workout' }, { text: 'Discard', style: 'destructive', onPress: () => edit(null) }])} />
      </>}
      {tab === 'Routines' && <>
        <Text accessibilityRole="header" style={s.title}>My routines</Text>
        <Text style={[s.body, { marginBottom: 16 }]}>{routines.length ? 'Saved on this device.' : 'Save your exercises and targets here to use them again.'}</Text>
        {!routines.length && <View style={{ marginBottom: 16 }}>
          <Primary icon={draft ? 'bookmark-outline' : 'add'} title={draft ? 'Save current workout' : 'Build a workout'}
            onPress={() => draft ? setNaming(draft.moves) : setPicker(true)} />
          {!!rows.length && <Link icon="time-outline" title="Save last workout as routine" onPress={() => run(async () => {
            setNaming(repeat(await log.detail(rows[0])));
          }, 'Connect to download the previous workout.')} />}
        </View>}
        {!!starter.length && <SampleRoutine moves={starter} start={() => start(starter)} />}
        {routines.map(r => <View key={r.name} style={styles.card}>
          <View style={styles.row}><Text style={styles.heading}>{r.name}</Text>
            <IconButton icon="trash-outline" label={'Delete ' + r.name} onPress={() => Alert.alert('Delete “' + r.name + '”?', 'Your workout history will stay intact.',
              [{ text: 'Cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(() => log.routine(r.name, null), 'Couldn’t delete this routine.') }])} />
          </View>
          <Preview moves={r.moves} />
          {!draft && <Primary title="Start routine" busy={false} onPress={() => start(r.moves)} />}
        </View>)}
      </>}
      {tab === 'History' && <>
        <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text accessibilityRole="header" style={s.title}>History</Text>
          {(!!rows.length || search !== null) && <Link icon={search === null ? 'search-outline' : undefined} title={search === null ? 'Search' : 'Cancel'}
            onPress={() => { Keyboard.dismiss(); setSearch(search === null ? '' : null); }} />}
        </View>
        {day && <View style={[styles.row, { justifyContent: 'space-between' }]}>
          <Text style={s.body}>{new Date(day + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}</Text>
          <Link title="All dates" onPress={() => setDay(null)} />
        </View>}
        {search !== null && <Field search label="Search by exercise" autoFocus value={search} onChangeText={setSearch}
          placeholder="Search by exercise" returnKeyType="search" />}
        {demo ? <Text style={[s.body, { marginBottom: 14 }]}>Demo workouts stay on this device.</Text>
          : <SyncStatus log={log} count={waiting} />}
        {!rows.length && !log.syncing && <View style={styles.card}>
          <Text style={[styles.heading, { flex: 0, marginBottom: 8 }]}>{log.status ? 'No workouts saved here' : 'No workouts yet'}</Text>
          <Text style={s.body}>{log.status ? 'Reconnect to load your history.' : 'Send a set in Workout to see it here.'}</Text>
          <Link title="Go to chat" onPress={() => { setEditing(false); switchTab('Workout'); }} />
        </View>}
        {!!rows.length && !visibleRows.length && <View style={styles.card}>
          <Text style={s.body}>{search ? 'No matching exercises.' : 'No workouts logged on this day.'}</Text>
          {!!search && <Link title="Clear search" onPress={() => setSearch('')} />}
        </View>}
        {visibleRows.map(row => <View key={row.id} style={styles.card}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: expanded?.id === row.id }} onPress={() => show(row)}>
            <Text style={styles.caption}>{sessionLabel(row)}</Text>
            {!demo && row.revision === 0 && <Text style={{ color: colors.muted, marginTop: 6 }}>Saved on this device · Upload pending</Text>}
            <View style={[styles.row, { marginTop: 8 }]}>
              <Text style={styles.heading}>{row.first_exercise}{row.move_count > 1 ? '  +' + (row.move_count-1) : ''}</Text>
              <Ionicons name={expanded?.id === row.id ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
            </View>
            <WorkoutStats row={row} />
          </Pressable>
          {expanded?.id === row.id && <Reveal>{details(expanded)}</Reveal>}
        </View>)}
      </>}
    </Reveal>
    </View>
    </ScrollView>}
    {draft && editing && tab === 'Workout' && <WorkoutBar draft={draft} finish={finish} busy={busy} />}
    <Navigation tab={tab} select={switchTab} busy={busy} />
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
      <View style={{ flex: 1, justifyContent: 'center', padding: 22, backgroundColor: colors.veil }}>
        <View style={styles.card}>
          <Field label="Routine name" autoFocus placeholder="Upper body" value={name} maxLength={60} editable={!busy} onChangeText={setName} onSubmitEditing={saveRoutine} />
          <Primary title="Save routine" disabled={!name.trim()} busy={busy} onPress={saveRoutine} />
          <Link title="Cancel" disabled={busy} onPress={() => { setNaming(null); setName(''); }} />
        </View>
      </View>
    </Modal>}
  </SafeAreaView>;
}
