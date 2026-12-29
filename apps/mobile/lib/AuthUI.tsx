import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const lime = '#c1f57b';
export function Brand({ action }: { action?: ReactNode }) {
  return <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, transform: [{ skewX: '-14deg' }] }}>
      {[14, 26, 20].map(height => <View key={height} style={{ height, width: 6, borderRadius: 2, backgroundColor: lime }} />)}
    </View>
    <Text numberOfLines={1} adjustsFontSizeToFit style={{ flex: 1, color: '#f1faf6', fontSize: 22, fontWeight: '900', letterSpacing: -0.8, marginLeft: 11, marginRight: 12 }}>LetMeRep</Text>
    {action && <View style={{ marginRight: __DEV__ ? 56 : 0 }}>{action}</View>}
  </View>;
}

export function Page({ children, action }: { children: ReactNode; action?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView style={{ flex: 1, backgroundColor: '#0a2022' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <StatusBar barStyle="light-content" />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{
      paddingTop: insets.top + 12, paddingBottom: insets.bottom + 28, paddingHorizontal: 24,
      flexGrow: 1, width: '100%', maxWidth: 500, alignSelf: 'center',
    }}>
      <View style={{ marginBottom: 30 }}><Brand action={action} /></View>
      {children}
    </ScrollView>
  </KeyboardAvoidingView>;
}

export function Header({ title, hint }: { title: string; hint: string }) {
  return <View style={{ marginBottom: 26 }}>
    <Text accessibilityRole="header" style={s.title}>{title}</Text>
    <Text style={s.body}>{hint}</Text>
  </View>;
}

export function Field({ label, secret, ...props }: TextInputProps & { label: string; secret?: boolean; ref?: React.Ref<React.ComponentRef<typeof TextInput>> }) {
  const [visible, setVisible] = useState(false);
  const [focus, setFocus] = useState(false);
  return <View style={{ marginBottom: 17 }}>
    <Text style={s.label}>{label}</Text>
    <View style={[s.input, focus && { borderColor: lime }]}>
      <TextInput autoCapitalize="none" autoCorrect={false} accessibilityLabel={label} placeholderTextColor="#85a19e"
        selectionColor={lime} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)}
        style={{ color: 'white', fontSize: 16, flex: 1, paddingVertical: 13, paddingHorizontal: 14 }}
        secureTextEntry={secret && !visible} {...props} />
      {secret && <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
        onPress={() => setVisible(!visible)} style={{ padding: 14 }}>
        <Text style={s.link}>{visible ? 'Hide' : 'Show'}</Text>
      </Pressable>}
    </View>
  </View>;
}

type Action = { title: string; onPress: () => void; disabled?: boolean };
export function Link({ title, onPress, disabled }: Action) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={({ pressed }) => ({ minHeight: 48, minWidth: 48, justifyContent: 'center', opacity: disabled || pressed ? 0.55 : 1 })}>
    <Text style={s.link}>{title}</Text>
  </Pressable>;
}

export function Primary({ title, onPress, busy, disabled }: Action & { busy: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ busy, disabled: busy || disabled }}
    disabled={busy || disabled} onPress={onPress} style={({ pressed }) => [s.primary, { opacity: pressed || disabled ? 0.65 : 1 }]}>
    {busy ? <ActivityIndicator color="#102c30" /> : <Text style={{ color: '#0a2022', fontSize: 16, fontWeight: '800' }}>{title}</Text>}
  </Pressable>;
}

export function Notice({ message }: { message: string }) {
  return message ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={s.notice}>{message}</Text> : null;
}

export const s = StyleSheet.create({
  title: { fontSize: 34, fontWeight: '800', color: '#f1faf6', letterSpacing: -1, marginBottom: 9 },
  body: { fontSize: 15, lineHeight: 22, color: '#abc4c0' },
  label: { fontSize: 14, fontWeight: '600', color: '#dfefeb', marginBottom: 8 },
  input: { backgroundColor: '#112f31', borderColor: '#426063', borderWidth: 1, borderRadius: 13, flexDirection: 'row', alignItems: 'center', minHeight: 54 },
  link: { color: lime, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  primary: { backgroundColor: lime, borderRadius: 14, minHeight: 55, justifyContent: 'center', alignItems: 'center', marginVertical: 10 },
  notice: { color: '#ffc7af', fontSize: 15, lineHeight: 21, marginBottom: 13 },
  footer: { marginTop: 20, borderTopColor: '#294749', borderTopWidth: 1, paddingTop: 14, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
