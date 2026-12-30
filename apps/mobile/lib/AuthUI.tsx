import { useState, type ReactNode } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { colors, Reveal } from './theme';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
export function Brand({ action }: { action?: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, transform: [{ skewX: '-14deg' }] }}>
      {[14, 26, 20].map(height => <View key={height} style={{ height, width: 6, borderRadius: 2, backgroundColor: colors.ink }} />)}
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, color: colors.ink, fontSize: 21, fontWeight: '800', letterSpacing: -0.8, marginLeft: 11, marginRight: 12 }}>LetMeRep</Text>
    {action && <View style={{ marginRight: __DEV__ ? 56 : 0 }}>{action}</View>}
  </View>;
}

export function Page({ children, action, step }: { children: ReactNode; action?: ReactNode; step?: string }) {
  const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.canvas }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <StatusBar barStyle="dark-content" />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{
      paddingTop: insets.top + 12, paddingBottom: insets.bottom + 28, paddingHorizontal: 24,
      flexGrow: 1, width: '100%', maxWidth: 500, alignSelf: 'center',
    }}>
      <View style={{ marginBottom: 30 }}><Brand action={action} /></View>
      <Reveal key={step}>{children}</Reveal>
    </ScrollView>
  </KeyboardAvoidingView>;
}

export function Header({ title, hint }: { title: string; hint: string }) {
  return <View style={{ marginBottom: 26 }}>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    <Text style={s.body}>{hint}</Text>
  </View>;
}

export function Field({ label, secret, search, ...props }: TextInputProps & { label: string; secret?: boolean; search?: boolean; ref?: React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const [visible, setVisible] = useState(false);
  const [focus, setFocus] = useState(false);
  return <View style={{ marginBottom: 17 }}>
    {!search && <Text style={s.label}>{label}</Text>}
    <View style={[s.input, focus && { borderColor: colors.ink }]}>
      {search && <Ionicons name="search-outline" color={colors.muted} size={20} style={{ marginLeft: 14 }} />}
      <TextInput autoCapitalize="none" autoCorrect={false} accessibilityLabel={label} placeholderTextColor={colors.hint}
        selectionColor="#bdbdc4" cursorColor={colors.ink} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{ color: colors.ink, fontSize: 16, flex: 1, paddingVertical: 13, paddingHorizontal: 14 }}
        secureTextEntry={secret && !visible} {...props} />
      {secret && <IconButton label={visible ? 'Hide password' : 'Show password'}
        icon={visible ? 'eye-off-outline' : 'eye-outline'} onPress={() => setVisible(!visible)} />}
      {search && !!props.value && <IconButton label="Clear search" icon="close-circle"
        onPress={() => props.onChangeText?.('')} />}
    </View>
  </View>;
}


type Action = { title: string; onPress: () => void; disabled?: boolean; icon?: IconName };

export function IconButton({ label, icon, onPress, disabled }: Omit<Action, 'title' | 'icon'> & { label: string; icon: IconName }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.iconButton, pressed && { backgroundColor: colors.soft }]}>
    <Ionicons name={icon} size={21} color={colors.muted} />
  </Pressable>;
}

export function Link({ title, onPress, disabled, icon }: Action) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [s.action, { opacity: disabled || pressed ? 0.5 : 1 }]}>
    {icon && <Ionicons name={icon} size={18} color={colors.ink} />}
    <Text style={s.link}>{title}</Text>
  </Pressable>;
}

export function Primary({ title, onPress, busy = false, disabled, icon, secondary }: Action & { busy?: boolean; secondary?: boolean }) {
  const color = secondary ? colors.ink : colors.paper;
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ busy, disabled: busy || disabled }}
    disabled={busy || disabled} onPress={onPress} style={({ pressed }) => [s.action, s.primary,
      secondary && { backgroundColor: colors.soft }, pressed && { opacity: 0.7 }, disabled && { backgroundColor: colors.hint }]}>
    {busy ? <ActivityIndicator color={color} /> : <>
      {icon && <Ionicons name={icon} size={20} color={color} />}
      <Text style={{ color, fontSize: 15, fontWeight: '600', textAlign: 'center', flexShrink: 1 }}>{title}</Text>
    </>}
  </Pressable>;
}

export function Notice({ message }: { message: string }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>{message}</Text> : null;
}

export const s = StyleSheet.create({
  title: { fontSize: 32, fontWeight: '700', color: colors.ink, letterSpacing: -1.1, marginBottom: 6 },
  body: { fontSize: 15, lineHeight: 22, color: colors.muted },
  label: { fontSize: 14, fontWeight: '600', color: colors.ink, marginBottom: 8 },
  input: { backgroundColor: colors.paper, borderColor: colors.border, borderWidth: 1, borderRadius: 14, flexDirection: 'row', alignItems: 'center', minHeight: 52 },
  action: { flexDirection: 'row', gap: 6, minHeight: 48, minWidth: 48, justifyContent: 'center', alignItems: 'center' },
  iconButton: { width: 48, height: 48, borderRadius: 24, justifyContent: 'center', alignItems: 'center' },
  link: { color: colors.ink, fontSize: 14, fontWeight: '600', textAlign: 'center', flexShrink: 1 },
  primary: { backgroundColor: colors.ink, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, minHeight: 50, marginVertical: 8 },
  notice: { backgroundColor: colors.soft, borderLeftWidth: 3, borderColor: colors.ink, padding: 12, color: colors.ink, fontSize: 15, lineHeight: 21, marginBottom: 13 },
  footer: { marginTop: 12, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', columnGap: 6 },
});
