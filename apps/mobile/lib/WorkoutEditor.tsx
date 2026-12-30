import { useRef, useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, Reveal, useTransitionValue } from './theme';
import { Alert, Animated, Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { Field, IconButton, Link, Primary, s } from './AuthUI';
import { numbers, type Draft, type Exercise, type Move } from './training';

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas, width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { backgroundColor: colors.paper, borderColor: colors.line, borderWidth: 1, borderRadius: 20, padding: 16, marginBottom: 14 },
  heading: { color: colors.ink, fontSize: 19, fontWeight: '600', flex: 1, letterSpacing: -0.45 },
  caption: { color: colors.muted, fontWeight: '500', fontSize: 12, letterSpacing: 0.2 },
  metric: { color: colors.ink, fontSize: 23, fontWeight: '600', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  stat: { color: colors.ink, fontSize: 17, fontWeight: '600', fontVariant: ['tabular-nums'] },
  cell: { flex: 1, backgroundColor: colors.canvas, color: colors.ink, fontSize: 17, fontVariant: ['tabular-nums'], borderRadius: 11, textAlign: 'center', minHeight: 48, paddingHorizontal: 2, borderWidth: 1, borderColor: colors.line },
  checked: { color: colors.ink, fontWeight: '600', backgroundColor: colors.paper, borderColor: colors.paper },
  square: { width: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  rule: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, marginTop: 12 },
  sheet: { backgroundColor: colors.paper, paddingHorizontal: 22, paddingBottom: 28, borderTopLeftRadius: 26, borderTopRightRadius: 26, height: '88%', width: '100%', maxWidth: 540, alignSelf: 'center' },
});

export function ExercisePicker({ exercises, select, close }: {
  exercises: Exercise[]; select: (item: Exercise) => void; close: () => void;
}) {
  const [search, setSearch] = useState('');
  const terms = search.toLowerCase().trim().split(/\s+/);
  const matches = exercises.filter(e => terms.every(term => e.label.toLowerCase().includes(term)));
  return <Modal transparent animationType="slide" onRequestClose={close}>
    <View style={{ flex: 1, backgroundColor: colors.veil, justifyContent: 'flex-end' }}>
      <Pressable onPress={close} style={{ flex: 1 }} accessibilityLabel="Dismiss" />
      <View style={styles.sheet}>
        <View style={[styles.row, { marginVertical: 12 }]}>
          <Text accessibilityRole="header" style={[styles.heading, { fontSize: 23 }]}>Add exercise</Text>
          <IconButton label="Close" icon="close" onPress={close} />
        </View>
        <Field search label="Search exercises" placeholder="Search exercises" value={search} onChangeText={setSearch}
          returnKeyType="search" onSubmitEditing={() => { if (matches.length === 1) select(matches[0]); }} />
        <ScrollView showsVerticalScrollIndicator={false} automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
          {!matches.length && <Text style={s.body}>No matches. Send a set in chat to add a new exercise automatically.</Text>}
          {matches.map(item => <Pressable accessibilityRole="button" accessibilityLabel={item.label} key={item.id} onPress={() => select(item)}
            style={({ pressed }) => [styles.row, { minHeight: 58, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: pressed ? colors.soft : colors.paper }]}>
            <Text style={[s.label, { flex: 1, fontSize: 16, fontWeight: '500', marginBottom: 0 }]}>{item.label}</Text>
            {!!item.verification && <Text style={styles.caption}>{item.verification === 'verified' ? 'AI recognized' : 'Custom'}</Text>}
            <Ionicons name="add" size={22} color={colors.muted} />
          </Pressable>)}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

export function WorkoutBar({ draft, finish, busy }: {
  draft: Draft; finish: () => void; busy: boolean;
}) {
  const ready = draft.moves.some(move => move.sets.some(entry => entry.done));
  return <Primary title="Save checked sets" onPress={finish} busy={busy} disabled={!ready} />;
}

function ExerciseCard({ move, compact, children }: { move: Move; compact: boolean; children: React.ReactNode }) {
  const [expanded, setExpanded] = useState(true);
  const completed = move.sets.filter(set => set.done).length;
  const hint = /barbell|deadlift|squat/i.test(move.label) ? 'Include the bar in the weight.' : 'Enter the total load in kg.';
  return <View style={[styles.card, { paddingVertical: 12 }, compact && { paddingHorizontal: 9 }]}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={[styles.row, { minHeight: 48 }]}
      onPress={() => { Keyboard.dismiss(); setExpanded(!expanded); }}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[styles.heading, { flex: 0 }]}>{move.label}</Text>
        <Text style={[s.body, { fontSize: 14 }]}>{expanded ? hint : completed + ' of ' + move.sets.length + ' sets done'}</Text>
      </View>
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
    </Pressable>
    {expanded && <Reveal>{children}</Reveal>}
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
  const progress = useTransitionValue(done.length / sets.length);
  function update(index: number, entries: Move['sets']) {
    const moves = draft.moves.map((m,i) => i === index ? { ...m, sets: entries } : m).filter(m => m.sets.length);
    edit({ ...draft, moves, restUntil: null });
  }
  return <>
    <View style={[styles.row, { marginBottom: 16, paddingHorizontal: 4 }]}>
      {[[draft.moves.length, 'Exercises'], [done.length + ' / ' + sets.length, 'Sets done'], [(volume / 1000).toLocaleString(), 'Lifted (kg)']].map(([n, label]) =>
        <View key={label} style={{ flex: 1 }}><Text style={styles.metric} adjustsFontSizeToFit numberOfLines={1}>{n}</Text>
          <Text style={styles.caption}>{label}</Text></View>)}
    </View>
    <View accessibilityRole="progressbar" accessibilityLabel="Completed sets" accessibilityValue={{ min: 0, max: sets.length, now: done.length }}
      style={{ height: 4, borderRadius: 2, backgroundColor: colors.line, marginBottom: 18 }}>
      <Animated.View style={{ height: 4, borderRadius: 2, backgroundColor: colors.ink, transformOrigin: 'left', transform: [{ scaleX: progress }] }} />
    </View>
    {draft.moves.map((move, i) => <ExerciseCard key={i + move.id} move={move} compact={compact}>
      <View style={[grid, { marginTop: 12, marginBottom: 6 }]}>
        {[compact ? '#' : 'Set','kg','Reps','Done',''].map((label,j) => <Text key={j} numberOfLines={1} adjustsFontSizeToFit
          style={[styles.caption, { textAlign: 'center' }, j===1 ? loadColumn : j===2 ? { flex: 1 } : { width: j===0 ? 24 : 48 }]}>{label}</Text>)}
      </View>
      {move.sets.map((set, j) => {
        const name = move.label + ', set ' + (j + 1);
        const rowId = i + '-' + j;
        function change(patch: Partial<typeof set>) {
          update(i, move.sets.map((v,k) => k === j ? { ...v, ...patch } : v));
        }
        function toggle() {
          Keyboard.dismiss();
          if (!set.done) {
            try { numbers(set); } catch (error) { return Alert.alert('Check this set', (error as Error).message); }
          }
          change({ done: !set.done });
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
            keyboardType={field === 'reps' ? 'number-pad' : 'decimal-pad'} placeholder="–" placeholderTextColor={colors.hint} cursorColor={colors.ink} selectionColor={colors.border}
            ref={field === 'reps' ? node => { if (node) repsFields.current.set(rowId, node); else repsFields.current.delete(rowId); } : undefined}
            returnKeyType={field === 'loadKg' ? 'next' : 'done'}
            submitBehavior={field === 'loadKg' ? 'submit' : 'blurAndSubmit'}
            onSubmitEditing={field === 'loadKg' ? () => repsFields.current.get(rowId)?.focus() : undefined}
            onFocus={() => setFocus(rowId + field)} onBlur={() => setFocus('')}
            style={[styles.cell, field === 'loadKg' && loadColumn,
              compact && set[field].length > (field === 'loadKg' ? 5 : 3) && { fontSize: 13 },
              set.done && styles.checked, focus === rowId + field && { borderColor: colors.ink, backgroundColor: colors.paper }]} editable={!set.done}
            onChangeText={value => change({ [field]: value.replace(',', '.') })} />)}
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: set.done }} accessibilityLabel={name + ' completed'}
            onPress={toggle} style={({ pressed }) => [styles.square, pressed && { opacity: 0.6 }]}>
            <View style={{ width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center',
              borderWidth: 1.5, borderColor: set.done ? colors.ink : colors.hint, backgroundColor: set.done ? colors.ink : colors.paper }}>
              {set.done && <Ionicons name="checkmark" size={21} color={colors.paper} />}
            </View>
          </Pressable>
          <IconButton icon="close" label={'Remove ' + name} onPress={remove} />
        </View>;
      })}
      {move.sets.length < 30 && <Primary secondary icon="add" title="Add set" onPress={() => update(i, [...move.sets, { ...move.sets[move.sets.length - 1], done: false }])} />}
    </ExerciseCard>)}
    {draft.moves.length < 20 && <Link icon="add" title="Add exercise" onPress={pick} />}
    {!done.length && <Text style={[s.body, { textAlign: 'center' }]}>Check the sets you want to save.</Text>}
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Link title="Save as routine" onPress={save} /><Link title="Discard" onPress={discard} />
    </View>
  </>;
}
