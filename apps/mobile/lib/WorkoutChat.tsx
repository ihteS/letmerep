import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Crypto from 'expo-crypto';
import { Link, Notice, s } from './AuthUI';
import { ExercisePicker, styles } from './WorkoutEditor';
import { Week } from './WorkoutHome';
import { colors, Reveal } from './theme';
import { chatRevision, localDay, prepareMessage, todaysLog, type Correction } from './chat';
import { type Exercise, type HistoryRow, type Pending, volumeGrams } from './training';

type Props = {
  chat: Pending | null; exercises: Exercise[]; rows: HistoryRow[];
  owner: string; send: (item: Pending, created?: Exercise) => Promise<void>; history: (day: string) => void;
  resume?: () => void; offline?: boolean;
};

function Verification({ exercise }: { exercise?: Exercise }) {
  if (!exercise?.verification) return null;
  const label = {
    local: 'Saved in demo · AI check requires sign-in',
    pending: 'Saved · AI check pending',
    verified: 'AI recognized this exercise',
    uncertain: 'Saved as custom · AI couldn’t confirm the name',
  }[exercise.verification];
  return <View accessibilityLiveRegion="polite" style={[styles.row, { marginBottom: 8 }]}>
    <Ionicons name={exercise.verification === 'verified' ? 'sparkles-outline' : 'information-circle-outline'}
      size={15} color={colors.muted} />
    <Text style={[styles.caption, { flex: 1 }]}>{label}</Text>
  </View>;
}

export function WorkoutChat({ owner, chat, exercises, rows, send, history, resume, offline }: Props) {
  const [today, setToday] = useState(() => new Date());
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [correction, setCorrection] = useState<Correction | null>(null);
  const [picker, setPicker] = useState(false);
  const [saving, setSaving] = useState(false);
  const lock = useRef(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const follow = useRef(false);
  const current = useMemo(() => todaysLog(chat, today), [chat, today]);
  const last = current?.moves[current.moves.length - 1];
  const day = localDay(today);
  const others = rows.filter(row => row.local_day === day && row.id !== current?.id);

  useEffect(() => {
    function refresh() { setToday(new Date()); }
    const midnight = new Date(today);
    midnight.setHours(24, 0, 0, 0);
    const timer = setTimeout(refresh, Math.max(1, midnight.getTime() - Date.now()));
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [today]);

  function fill(text: string, edit: Correction | null = null) {
    setMessage(text);
    setError('');
    setCorrection(edit);
    input.current?.focus();
  }

  async function submit() {
    if (lock.current || !message.trim()) return;
    const now = new Date();
    setToday(now);
    const log = todaysLog(chat, now);
    let item: Pending;
    let created: Exercise | undefined;
    lock.current = true;
    try {
      const target = correction && log?.moves[correction.move];
      const previous = target && correction ? { ...target, sets: [target.sets[correction.set]] } : log?.moves[log.moves.length - 1];
      const result = await prepareMessage(message, exercises, previous, owner,
        seed => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, seed));
      created = result.created;
      item = chatRevision(log, result.entry, now, Crypto.randomUUID, correction ?? undefined);
    } catch (e) { lock.current = false; setError((e as Error).message); return; }
    setSaving(true);
    setError('');
    try {
      follow.current = !correction;
      await send(item, created);
      setMessage('');
      setCorrection(null);
      Keyboard.dismiss();
    } catch {
      follow.current = false;
      setError('Couldn’t save this set. Your message is still here. Try again.');
    }
    finally { setSaving(false); lock.current = false; }
  }

  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      contentContainerStyle={{ flexGrow: 1, paddingTop: 8, paddingBottom: 12 }}
      onContentSizeChange={() => {
        if (follow.current) { follow.current = false; scroll.current?.scrollToEnd(); }
      }}>
      <Week today={today} rows={rows} open={history} />
      {resume && <View style={[styles.card, styles.row, { paddingVertical: 0 }]}>
        <Text style={[s.body, { flex: 1 }]}>Saved draft</Text>
        <Link title="Resume" onPress={resume} />
      </View>}
      {!!others.length && <Link icon="layers-outline" title="View all of today’s sets" onPress={() => history(day)} />}
      {!current ? <View style={ui.welcome}>
        <Image source={require('../assets/dumbbell.png')} resizeMode="contain" accessible={false} style={ui.image} />
        <Text accessibilityRole="header" style={ui.title}>What did you lift?</Text>
        <Text style={[s.body, { textAlign: 'center', marginBottom: 8 }]}>Type any exercise. New names are saved automatically.</Text>
        {['Leg press 130kg 12 reps', 'Push-ups 15 reps'].map(example =>
          <Pressable key={example} accessibilityRole="button" accessibilityLabel={'Try ' + example} onPress={() => fill(example)}
            style={({ pressed }) => [ui.example, pressed && { opacity: 0.6 }]}>
            <Text style={s.link}>{example}</Text>
            <Ionicons name="arrow-up-outline" style={{ transform: [{ rotate: '45deg' }] }} size={16} color={colors.muted} />
          </Pressable>)}
      </View> : <>
        <View style={[styles.row, { marginBottom: 14 }]}>
          <Text style={styles.heading}>Logged sets</Text>
          <Text style={s.body}>{(volumeGrams(current) / 1000).toLocaleString()} kg lifted</Text>
        </View>
        {current.moves.map((move, i) => <View key={i + move.variationId} style={styles.card}>
          <Text style={[styles.heading, { flex: 0, marginBottom: 6 }]}>{move.label}</Text>
          <Verification exercise={exercises.find(e => e.id === move.variationId)} />
          {move.sets.map((set, j) => {
            const line = (set.loadG ? set.loadG / 1000 + ' kg × ' : '') + set.reps + (set.reps === 1 ? ' rep' : ' reps');
            return <Reveal key={j + line}>
              <Pressable accessibilityRole="button" accessibilityLabel={'Edit ' + move.label + ', ' + line} disabled={saving}
                onPress={() => fill(move.label + ' ' + set.loadG / 1000 + 'kg ' + set.reps + ' reps',
                  { operationId: current.operationId, move: i, set: j })}
                style={({ pressed }) => [styles.row, ui.set, pressed && { opacity: 0.55 }]}>
                <Ionicons name="checkmark-circle" color={colors.ink} size={19} />
                <Text style={[styles.stat, { flex: 1, fontSize: 16 }]}>{line}</Text>
                <Ionicons name="pencil-outline" color={colors.muted} size={16} />
              </Pressable>
            </Reveal>;
          })}
        </View>)}
        <Text accessibilityLiveRegion="polite" style={[s.body, { fontSize: 14, textAlign: 'center' }]}>
          {offline ? 'Saved on this device. Sync pending.' : 'Saved to today’s log.'}
        </Text>
      </>}
    </ScrollView>
    <View style={{ paddingVertical: 10 }}>
      {correction && <View style={styles.row}>
        <Text style={[s.label, { flex: 1, marginBottom: 0 }]}>Editing set {correction.set + 1}</Text>
        <Link title="Cancel" disabled={saving} onPress={() => fill('')} />
      </View>}
      <Notice message={error} />
      {!error && !correction && last && !message && <Text numberOfLines={2} style={ui.hint}>Same weight on {last.label}? Just type “10 reps”.</Text>}
      <View style={ui.composer}>
        <Pressable accessibilityRole="button" accessibilityLabel="Exercise list" disabled={saving || !!correction}
          onPress={() => { Keyboard.dismiss(); setPicker(true); }} style={styles.square}>
          <Ionicons name="list-outline" size={23} color={colors.muted} />
        </Pressable>
        <TextInput ref={input} value={message} onChangeText={text => { setMessage(text); setError(''); }}
          style={ui.text} placeholder="Type a set…" placeholderTextColor={colors.hint} cursorColor={colors.ink}
          selectionColor={colors.border} accessibilityLabel="Log a set" autoCorrect={false} maxLength={180}
          returnKeyType="send" submitBehavior="submit" onSubmitEditing={submit} editable={!saving} />
        <Pressable accessibilityRole="button" accessibilityLabel={correction ? 'Update set' : 'Send set'}
          disabled={saving || !message.trim()} onPress={submit} style={styles.square}>
          <View style={[ui.send, !message.trim() && { backgroundColor: colors.soft }]}>
            {saving ? <ActivityIndicator color={colors.paper} /> : <Ionicons name={correction ? 'checkmark' : 'arrow-up'}
              color={message.trim() ? colors.paper : colors.muted} size={23} />}
          </View>
        </Pressable>
      </View>
    </View>
    {picker && <ExercisePicker exercises={exercises} close={() => setPicker(false)} select={exercise => {
      setPicker(false);
      const values = message.match(/\d.*$/)?.[0] ?? '';
      fill(exercise.label + ' ' + values, correction);
    }} />}
  </KeyboardAvoidingView>;
}

const ui = StyleSheet.create({
  welcome: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 16, gap: 9 },
  image: { width: 108, height: 108, marginBottom: 12, filter: [{ dropShadow: { offsetX: 0, offsetY: 6, standardDeviation: 5, color: '#00000020' } }] },
  title: { fontSize: 25, fontWeight: '700', letterSpacing: -0.7, color: colors.ink },
  example: { flexDirection: 'row', gap: 10, alignItems: 'center', paddingHorizontal: 16, minHeight: 45, borderRadius: 24, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.line },
  composer: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.paper, padding: 4, borderWidth: 1, borderColor: colors.border, borderRadius: 28 },
  text: { flex: 1, minHeight: 48, fontSize: 16, color: colors.ink, paddingRight: 4 },
  send: { width: 42, height: 42, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  set: { borderTopWidth: 1, borderColor: colors.line, minHeight: 50 },
  hint: { fontSize: 13, color: colors.muted, textAlign: 'center', marginBottom: 10 },
});
