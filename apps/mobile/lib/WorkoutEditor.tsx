import { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Field, Link, Primary, s } from './AuthUI';
import { duration, numbers, type Draft, type Exercise, type Move } from './training';

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#0a2022', width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 16 },
  hero: { backgroundColor: '#143638', padding: 20, borderRadius: 22, marginBottom: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { backgroundColor: '#112f31', borderColor: '#28494a', borderWidth: 1, borderRadius: 18, padding: 15, marginBottom: 14 },
  heading: { color: '#f1faf6', fontSize: 19, fontWeight: '700', flex: 1, letterSpacing: -0.35 },
  caption: { color: '#a7bfbb', fontWeight: '700', fontSize: 12, letterSpacing: 0.7 },
  metric: { color: '#eaf9f5', fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  cell: { flex: 1, backgroundColor: '#0a2426', color: '#e9f7f5', fontSize: 17, borderRadius: 10, textAlign: 'center', minHeight: 48, paddingHorizontal: 2, borderWidth: 1, borderColor: '#426063' },
  checked: { color: '#c1f57b', backgroundColor: '#1c4040' },
  square: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  rule: { borderTopWidth: 1, borderTopColor: '#315153', paddingTop: 8, marginTop: 8 },
  sheet: { backgroundColor: '#0a2022', padding: 22, paddingBottom: 36, borderTopLeftRadius: 26, borderTopRightRadius: 26, maxHeight: '88%' },
});

export function ExercisePicker({ exercises, select, close }: {
  exercises: Exercise[]; select: (item: Exercise) => void; close: () => void;
}) {
  const [search, setSearch] = useState('');
  const terms = search.toLowerCase().trim().split(/\s+/);
  const matches = exercises.filter(e => terms.every(term => e.label.toLowerCase().includes(term)));
  return <Modal transparent animationType="slide" onRequestClose={close}>
    <View style={{ flex: 1, backgroundColor: '#0009', justifyContent: 'flex-end' }}>
      <Pressable onPress={close} style={{ flex: 1 }} accessibilityLabel="Dismiss" />
      <View style={[styles.sheet, { height: '88%' }]}>
        <View style={styles.row}><Text style={styles.heading}>Add exercise</Text><Link title="Close" onPress={close} /></View>
        <Field label="Search exercises" placeholder="Squat, press, row…" value={search} onChangeText={setSearch}
          returnKeyType="search" onSubmitEditing={() => { if (matches.length === 1) select(matches[0]); }} />
        <ScrollView keyboardShouldPersistTaps="handled">
          {!matches.length && <Text style={s.body}>No matching exercises.</Text>}
          {!!search && <Link title="Clear search" onPress={() => setSearch('')} />}
          {matches.map(item => <Pressable accessibilityRole="button" key={item.id} onPress={() => select(item)}
            style={[styles.row, styles.rule, { paddingBottom: 9, minHeight: 48 }]}>
            <Text style={[s.label, { flex: 1, fontSize: 16, marginBottom: 0 }]}>{item.label}</Text>
            <Text style={[s.link, { fontSize: 22 }]}>+</Text>
          </Pressable>)}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

function Rest({ until, change }: { until: number; change: (value: number | null) => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [until]);
  const seconds = Math.max(0, Math.ceil((until - now) / 1000));
  return <View style={[styles.row, styles.card, { backgroundColor: '#1a4140', paddingVertical: 0, marginBottom: 0 }]}>
    <Text style={[styles.heading, { fontVariant: ['tabular-nums'] }]}>{seconds ? 'Rest  ' + Math.floor(seconds/60) + ':' + String(seconds%60).padStart(2,'0') : 'Rest complete'}</Text>
    <Link title="+30s" onPress={() => change(Math.max(Date.now(), until) + 30000)} />
    <Link title={seconds ? 'Skip' : 'Close'} onPress={() => change(null)} />
  </View>;
}

function Elapsed({ start }: { start: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <View>
    <Text style={styles.caption}>DURATION</Text>
    <Text style={styles.metric}>{duration(now - Date.parse(start))}</Text>
  </View>;
}

export function WorkoutBar({ draft, edit, finish, busy }: {
  draft: Draft; edit: (draft: Draft) => void; finish: () => void; busy: boolean;
}) {
  const ready = draft.moves.some(move => move.sets.some(entry => entry.done));
  return <View pointerEvents={busy ? 'none' : 'auto'} style={{ borderTopWidth: 1, borderTopColor: '#315153', paddingTop: 8 }}>
    {!!draft.restUntil && <Rest until={draft.restUntil} change={restUntil => edit({ ...draft, restUntil })} />}
    <View style={[styles.row, { gap: 24 }]}>
      <Elapsed start={draft.startedAt} />
      <View style={{ flex: 1 }}>
        <Primary title="Finish workout" onPress={finish} busy={busy} disabled={!ready} />
      </View>
    </View>
  </View>;
}

export function Editor({ draft, edit, pick, save, discard }: {
  draft: Draft; edit: (draft: Draft) => void;
  pick: () => void; save: () => void; discard: () => void;
}) {
  const repsFields = useRef(new Map<string, React.ComponentRef<typeof TextInput>>());
  const [focus, setFocus] = useState('');
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 365 || fontScale > 1.1;
  const grid = [styles.row, compact && { gap: 4 }];
  const loadColumn = { flex: compact ? 1.45 : 1.15 };
  const sets = draft.moves.flatMap(m => m.sets);
  const done = sets.filter(set => set.done);
  const volume = done.reduce((total, set) => total + numbers(set).loadG * Number(set.reps), 0);
  function update(index: number, entries: Move['sets'], restUntil = draft.restUntil) {
    const moves = draft.moves.map((m,i) => i === index ? { ...m, sets: entries } : m).filter(m => m.sets.length);
    edit({ ...draft, moves, restUntil });
  }
  return <>
    <View style={[styles.row, { marginBottom: 16, paddingHorizontal: 4 }]}>
      {[[draft.moves.length, 'EXERCISES'], [done.length + ' / ' + sets.length, 'SETS DONE'], [(volume / 1000).toLocaleString(), 'KG LIFTED']].map(([n, label]) =>
        <View key={label} style={{ flex: 1 }}><Text style={styles.metric} adjustsFontSizeToFit numberOfLines={1}>{n}</Text>
          <Text style={styles.caption}>{label}</Text></View>)}
    </View>
    <View style={{ height: 4, borderRadius: 2, backgroundColor: '#28494a', marginBottom: 16 }}>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: '#c1f57b', width: `${100 * done.length / sets.length}%` }} />
    </View>
    {draft.moves.map((move, i) => <View key={i + move.id} style={[styles.card, compact && { paddingHorizontal: 9 }]}>
      <Text style={[styles.heading, { flex: 0 }]}>{move.label}</Text>
      <Text style={[s.body, { marginVertical: 5 }]}>{/barbell|deadlift|squat/i.test(move.label) ? 'Include the bar in the weight.' : 'Enter the total load in kg.'}</Text>
      <View style={[grid, { marginVertical: 6 }]}>
        {[compact ? '#' : 'SET','KG','REPS','DONE',''].map((label,j) => <Text key={j} numberOfLines={1} adjustsFontSizeToFit
          style={[styles.caption, { textAlign: 'center' }, j===1 ? loadColumn : j===2 ? { flex: 1 } : { width: j===0 ? 24 : 48 }]}>{label}</Text>)}
      </View>
      {move.sets.map((set, j) => {
        const name = move.label + ', set ' + (j + 1);
        const rowId = i + '-' + j;
        function change(patch: Partial<typeof set>, rest = draft.restUntil) {
          update(i, move.sets.map((v,k) => k === j ? { ...v, ...patch } : v), rest);
        }
        function toggle() {
          Keyboard.dismiss();
          if (!set.done) {
            try { numbers(set); } catch (error) { return Alert.alert('Check this set', (error as Error).message); }
          }
          change({ done: !set.done }, set.done ? null : Date.now() + 90000);
        }
        function remove() {
          const apply = () => update(i, move.sets.filter((_, k) => k !== j));
          if (!set.done && move.sets.length > 1) return apply();
          Alert.alert(move.sets.length === 1 ? 'Remove ' + move.label + '?' : 'Remove this set?', undefined,
            [{ text: 'Cancel' }, { text: 'Remove', style: 'destructive', onPress: apply }]);
        }
        return <View key={j} style={[grid, { marginBottom: 8 }]}>
          <Text style={[s.body, { width: 24, textAlign: 'center' }]}>{j + 1}</Text>
          {(['loadKg','reps'] as const).map(field => <TextInput key={field} value={set[field]} selectTextOnFocus
            accessibilityLabel={name + (field === 'reps' ? ' reps' : ' kilograms')}
            keyboardType={field === 'reps' ? 'number-pad' : 'decimal-pad'} placeholder="–" placeholderTextColor="#7da29e"
            ref={field === 'reps' ? node => { if (node) repsFields.current.set(rowId, node); else repsFields.current.delete(rowId); } : undefined}
            returnKeyType={field === 'loadKg' ? 'next' : 'done'}
            submitBehavior={field === 'loadKg' ? 'submit' : 'blurAndSubmit'}
            onSubmitEditing={field === 'loadKg' ? () => repsFields.current.get(rowId)?.focus() : undefined}
            onFocus={() => setFocus(rowId + field)} onBlur={() => setFocus('')}
            style={[styles.cell, field === 'loadKg' && loadColumn,
              compact && set[field].length > (field === 'loadKg' ? 5 : 3) && { fontSize: 13 },
              set.done && styles.checked, focus === rowId + field && { borderColor: '#c1f57b' }]} editable={!set.done}
            onChangeText={value => change({ [field]: value.replace(',', '.') })} />)}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: set.done }} accessibilityLabel={name + ' completed'}
            onPress={toggle} style={[styles.square, { borderRadius: 10, backgroundColor: set.done ? '#c1f57b' : '#27494b' }]}>
            <Text style={{ fontSize: 21, color: set.done ? '#0a2022' : '#91afac' }}>✓</Text>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + name} onPress={remove} style={styles.square}>
            <Text style={{ color: '#a8bfbb', fontSize: 21 }}>×</Text>
          </Pressable>
        </View>;
      })}
      {move.sets.length < 30 && <Link title="+ Add set" onPress={() => update(i, [...move.sets, { ...move.sets[move.sets.length - 1], done: false }])} />}
    </View>)}
    {draft.moves.length < 20 && <Link title="+ Add exercise" onPress={pick} />}
    {!done.length && <Text style={[s.body, { textAlign: 'center' }]}>Tap ✓ to log a set and start a 90-second rest.</Text>}
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Link title="Save as routine" onPress={save} /><Link title="Discard" onPress={discard} />
    </View>
  </>;
}
