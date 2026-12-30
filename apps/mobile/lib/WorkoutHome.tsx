import { useEffect, useMemo, useState } from 'react';
import { Animated, Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { localDay } from './chat';
import { Primary, s } from './AuthUI';
import { colors, useTransitionValue } from './theme';
import { styles } from './WorkoutEditor';
import type { HistoryRow, Move } from './training';

const tabs = ['Workout', 'Routines', 'History'] as const;
export type Tab = typeof tabs[number];
const icons = { Workout: 'barbell', Routines: 'layers', History: 'time' } as const;

export function Navigation({ tab, select, busy }: { tab: Tab; select: (tab: Tab) => void; busy: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const [typing, setTyping] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setTyping(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setTyping(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  const index = useTransitionValue(tabs.indexOf(tab));
  const tabWidth = width / tabs.length;
  const translateX = useMemo(() => Animated.multiply(index, tabWidth), [index, tabWidth]);
  if (typing) return <View style={{ height: bottom }} />;
  return <View style={[home.nav, { paddingBottom: bottom }]} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    <Animated.View style={{ width: tabWidth, position: 'absolute', top: 0, alignItems: 'center',
      transform: [{ translateX }] }}>
      <View style={{ backgroundColor: colors.ink, height: 3, width: 36, borderRadius: 2 }} />
    </Animated.View>
    {tabs.map(name => {
      const active = name === tab;
      const color = active ? colors.ink : colors.hint;
      return <Pressable key={name} accessibilityRole="tab" accessibilityLabel={name} accessibilityState={{ selected: active }}
        disabled={busy} onPress={() => select(name)} style={({ pressed }) => [home.tab, pressed && { opacity: 0.6 }]}>
        <Ionicons name={active ? icons[name] : `${icons[name]}-outline`} size={24} color={color} />
        <Text style={{ fontSize: 12, fontWeight: active ? '700' : '500', color }}>{name}</Text>
      </Pressable>;
    })}
  </View>;
}

export function Week({ today, rows, open }: { today: Date; rows: HistoryRow[]; open: (day: string) => void }) {
  const weekday = (today.getDay() + 6) % 7;
  const completed = new Set(rows.map(row => row.local_day));
  return <View style={{ marginBottom: 20 }}>
    <View style={[styles.row, { justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: 14 }]}>
      <Text accessibilityRole="header" style={[s.title, { marginBottom: 0 }]}>Today</Text>
      <Text style={s.body}>{today.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</Text>
    </View>
    <View style={{ flexDirection: 'row', gap: 5 }}>
      {['M','T','W','T','F','S','S'].map((label, i) => {
        const day = new Date(today);
        day.setDate(today.getDate() - weekday + i);
        const key = localDay(day);
        const current = i === weekday;
        const logged = completed.has(key);
        const color = current ? colors.paper : colors.ink;
        return <Pressable key={key} disabled={i > weekday} accessibilityRole="button"
          accessibilityState={{ selected: current, disabled: i > weekday }}
          accessibilityLabel={day.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' }) + (logged ? ', workout logged' : '')}
          onPress={() => open(key)}
          style={({ pressed }) => [home.day, current && { backgroundColor: colors.ink }, i > weekday && { backgroundColor: 'transparent' }, pressed && { opacity: 0.65 }]}>
          <Text style={[styles.caption, { color: current ? color : colors.muted }]}>{label}</Text>
          <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.stat, { color: i > weekday ? colors.muted : color }]}>{day.getDate()}</Text>
          <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: logged ? color : 'transparent' }} />
        </Pressable>;
      })}
    </View>
  </View>;
}

export function SampleRoutine({ moves, start }: { moves: Move[]; start: () => void }) {
  return <View style={styles.card}>
    <View style={[styles.row, { marginBottom: 12 }]}>
      <Text style={styles.heading}>Full body</Text>
      <Text style={styles.caption}>Sample routine</Text>
    </View>
    {moves.map((move, i) => <View key={move.id} style={[styles.row, { marginBottom: 8 }]}>
      <Text style={[styles.caption, { width: 24 }]}>0{i + 1}</Text>
      <Text style={[s.body, { flex: 1 }]}>{move.label}</Text>
    </View>)}
    <Primary secondary icon="play-outline" title="Start sample routine" onPress={start} />
  </View>;
}

const home = StyleSheet.create({
  nav: { backgroundColor: colors.paper, flexDirection: 'row', marginHorizontal: -18, borderTopWidth: 1, borderColor: colors.line },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 66, paddingVertical: 8 },
  day: { flex: 1, backgroundColor: colors.paper, borderRadius: 16, alignItems: 'center', paddingTop: 10, paddingBottom: 6, gap: 4 },
});
