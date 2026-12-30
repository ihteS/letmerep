import { colors } from './theme';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Keyboard } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { api, ApiError } from './auth';
import { Field, Header, IconButton, Notice, Page, Primary } from './AuthUI';
import { WorkoutPanel } from './WorkoutPanel';

type State = 'loading' | 'retry' | 'profile' | 'ready';
type SessionInfo = { userId: string; onboardingRequired: boolean };

export function Member({ owner, signOut }: { owner: string; signOut: () => Promise<void> }) {
  const [state, setState] = useState<State>('loading');
  const [attempt, setAttempt] = useState(0);
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const cache = 'letmerep.profile.ready.' + owner;

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timer = setTimeout(() => controller.abort(), 10000);
    async function check() {
      try {
        const result: SessionInfo = await api('/me/session', { method: 'POST', signal: controller.signal });
        if (!active) return;
        if (result.userId !== owner) throw new ApiError(401);
        if (result.onboardingRequired) {
          setState('profile');
          await SecureStore.deleteItemAsync(cache).catch(() => {});
        } else {
          setState('ready');
          await SecureStore.setItemAsync(cache, 'true').catch(() => {});
        }
      } catch (error) {
        const offline = error instanceof ApiError ? error.status === 503 : controller.signal.aborted || error instanceof TypeError;
        const known = offline && await SecureStore.getItemAsync(cache).catch(() => null);
        if (!active) return;
        if (known === 'true') { setState('ready'); return; }
        setMessage(error instanceof ApiError && error.status === 401 ? 'Your session expired. Sign out and sign in again.'
          : error instanceof ApiError && error.status === 403 ? 'This account is unavailable. Check that your email is confirmed.'
          : error instanceof ApiError && error.status === 503 ? 'The account service is temporarily unavailable. Try again in a moment.'
          : 'We couldn’t load your profile. Check your connection and try again.');
        setState('retry');
      } finally { clearTimeout(timer); }
    }
    void check();
    return () => { active = false; controller.abort(); clearTimeout(timer); };
  }, [owner, cache, attempt]);

  async function save() {
    Keyboard.dismiss();
    if (!displayName.trim()) return setMessage('Enter a display name.');
    setBusy(true); setMessage('');
    try {
      await api('/me/profile', { method: 'PUT', body: JSON.stringify({
        displayName: displayName.trim(), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      }) });
      await SecureStore.setItemAsync(cache, 'true').catch(() => {});
      setState('ready');
    } catch (error) {
      setMessage(error instanceof ApiError && error.status === 401 ? 'Please sign out and sign in again.'
        : 'We couldn’t save your profile. Please try again.');
    } finally { setBusy(false); }
  }

  async function leave() {
    setBusy(true);
    try { await signOut(); }
    catch { setMessage('Sign-out didn’t finish. Please try again.'); }
    finally { setBusy(false); }
  }

  if (state === 'ready') return <WorkoutPanel ownerId={owner} exit={leave} exiting={busy} message={message} />;
  return <Page step={state} action={state !== 'loading' && <IconButton label="Sign out" icon="log-out-outline" disabled={busy} onPress={leave} />}>
    {state === 'loading' && <ActivityIndicator accessibilityLabel="Loading your account" color={colors.ink} />}
    {state === 'profile' && <>
      <Header title="Set up your profile" hint="Choose how you’ll appear to people you train with." />
      <Field label="Display name" placeholder="Your name" autoCapitalize="words" autoComplete="name" maxLength={80}
        editable={!busy} value={displayName} onChangeText={setDisplayName} returnKeyType="done" onSubmitEditing={save} />
    </>}
    <Notice message={message} />
    {state === 'profile' && <Primary title="Save and continue" busy={busy} onPress={save} />}
    {state === 'retry' && <Primary title="Try again" busy={busy} onPress={() => { setState('loading'); setMessage(''); setAttempt(n => n + 1); }} />}
  </Page>;
}
