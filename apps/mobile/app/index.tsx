import { colors } from '../lib/theme';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Text } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { api, supabase } from '../lib/auth';
import { AuthForm, DemoButton } from '../lib/AuthForm';
import { Page, s } from '../lib/AuthUI';
import { WorkoutPanel } from '../lib/WorkoutPanel';
import { Member } from '../lib/Member';

export default function Home() {
  const { code, flow, linkError } = useLocalSearchParams<{ code?: string; flow?: string; linkError?: string }>();
  const [owner, setOwner] = useState<string | null | undefined>();
  const [recovery, setRecovery] = useState(false);
  const [failedLink, setFailedLink] = useState(false);
  const [demo, setDemo] = useState(false);
  const [slow, setSlow] = useState(false);
  const openDemo = () => setDemo(true);
  const handled = useRef<string | null>(null);

  useEffect(() => {
    if (owner !== undefined) return;
    const timeout = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(timeout);
  }, [owner]);

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (!session) setRecovery(false);
      else setFailedLink(false);
      setOwner(session?.user.id ?? null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!code && !linkError) { handled.current = null; return; }
    setDemo(false);
    if (owner === undefined || handled.current === (code ?? 'error')) return;
    handled.current = code ?? 'error';
    async function finishLink() {
      try {
        if (owner) return;
        if (!code || typeof code !== 'string') throw new Error('Invalid link');
        const { error } = await supabase.auth.exchangeCodeForSession(code, flow ? { flowId: flow } : undefined);
        if (error) throw error;
      } catch { setFailedLink(true); }
      // Replacing the route would remount Home and lose PASSWORD_RECOVERY.
      finally { router.setParams({ code: undefined, flow: undefined, linkError: undefined }); }
    }
    void finishLink();
  }, [code, flow, linkError, owner]);

  async function leave() {
    if (!recovery) await api('/me/logout', { method: 'POST' }).catch(() => {});
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw error;
  }

  if (__DEV__ && demo && !code && !linkError && !recovery) {
    return <WorkoutPanel key="demo" ownerId="demo" exit={() => setDemo(false)} />;
  }
  if (owner === undefined || code || linkError) return <Page>
    <ActivityIndicator color={colors.ink} accessibilityLabel="Checking your session" />
    {slow && !code && !linkError && <>
      <Text style={[s.body, { marginTop: 16, textAlign: 'center' }]}>Still checking your session. This can take a moment when the connection is slow.</Text>
      {__DEV__ && <DemoButton open={openDemo} />}
    </>}
  </Page>;
  if (owner && !recovery) return <Member key={owner} owner={owner} signOut={leave} />;
  return <AuthForm key={recovery ? 'reset' : failedLink ? 'expired' : 'auth'} recovery={recovery}
    linkError={failedLink} cancelRecovery={leave} passwordChanged={() => setRecovery(false)} openDemo={openDemo} />;
}
