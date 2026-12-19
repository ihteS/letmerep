import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { api, supabase } from '../lib/auth';

const colors = { text: '#eaf4ef', muted: '#adc1bb', action: '#bdec78', bg: '#102c30' };
const inputStyle = { color: colors.text, borderColor: '#668480', borderWidth: 1, borderRadius: 8, padding: 12, marginBottom: 12 };

export default function Home() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [handle, setHandle] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('Sign in or create your account.');
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) setSignedIn(true); });
  }, []);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    try { await work(); } catch (error) { setMessage(error instanceof Error ? error.message : 'Something went wrong'); }
    finally { setBusy(false); }
  }
  const button = (label: string, action: () => Promise<void>) =>
    <Pressable accessibilityRole="button" disabled={busy} onPress={() => run(action)} style={{ backgroundColor: colors.action, padding: 15, borderRadius: 9, marginBottom: 10 }}>
      <Text style={{ color: '#102c30', fontWeight: '700', textAlign: 'center' }}>{label}</Text>
    </Pressable>;
  return <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.bg }}>
    <Text style={{ color: colors.text, fontSize: 34, fontWeight: '700', marginBottom: 8 }}>LetMeRep</Text>
    <Text style={{ color: colors.muted, marginBottom: 22 }}>{message}</Text>
    {busy && <ActivityIndicator color={colors.action} />}
    {!signedIn ? <>
      <TextInput placeholder="Email" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" value={email} onChangeText={setEmail} style={inputStyle} />
      <TextInput placeholder="Password" placeholderTextColor={colors.muted} secureTextEntry value={password} onChangeText={setPassword} style={inputStyle} />
      {button('Sign in', async () => {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        setSignedIn(true); setMessage('Signed in. Complete your profile.');
      })}
      {button('Create account (18+)', async () => {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setMessage('Check your email for the verification code, then enter it below.');
      })}
      <TextInput placeholder="Email verification code" placeholderTextColor={colors.muted} keyboardType="number-pad" value={code} onChangeText={setCode} style={inputStyle} />
      {button('Verify email', async () => {
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'signup' });
        if (error) throw error;
        setSignedIn(true); setMessage('Email verified. Complete your profile.');
      })}
    </> : <>
      <TextInput placeholder="Handle" placeholderTextColor={colors.muted} autoCapitalize="none" value={handle} onChangeText={setHandle} style={inputStyle} />
      <TextInput placeholder="Display name" placeholderTextColor={colors.muted} value={displayName} onChangeText={setDisplayName} style={inputStyle} />
      {button('Confirm adult account and save profile', async () => {
        await api('/me/bootstrap', { method: 'POST', body: JSON.stringify({ adultConfirmed: true, noticeVersion: 'pilot-1' }) });
        await api('/me/profile', { method: 'PUT', body: JSON.stringify({ handle, displayName, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, locale: 'en-IN', units: 'kg' }) });
        setMessage('Profile ready. Workout and meal screens are next in the build sequence.');
      })}
      {button('Sign out', async () => {
        try { await api('/me/logout', { method: 'POST' }); } finally {
          await supabase.auth.signOut({ scope: 'local' }); setSignedIn(false); setMessage('Signed out');
        }
      })}
    </>}
  </ScrollView>;
}
