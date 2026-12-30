import { colors } from './theme';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, Pressable, Text, TextInput, View } from 'react-native';
import { redirectTo, supabase } from './auth';
import { Field, Header, Link, Notice, Page, Primary, s } from './AuthUI';

export function DemoButton({ open }: { open: () => void }) {
  return <Pressable accessibilityRole="button" onPress={open}
    style={({ pressed }) => [s.input, { padding: 16, marginTop: 20, opacity: pressed ? 0.7 : 1 }]}>
    <View style={{ flex: 1 }}>
      <Text style={[s.label, { fontSize: 16, marginBottom: 3 }]}>Try a demo workout</Text>
      <Text style={s.body}>Test data stays on this device.</Text>
    </View>
    <Text style={[s.link, { fontSize: 22 }]}>→</Text>
  </Pressable>;
}

type Step = 'login' | 'register' | 'verify' | 'forgot' | 'recover' | 'newPassword';
const minimum = 15;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function authMessage(error: unknown): string {
  if ((error as { name?: string })?.name === 'AuthRetryableFetchError') {
    return 'Can’t reach the sign-in service. Check your connection and try again in a moment.';
  }
  const code = (error as { code?: string })?.code;
  switch (code) {
    case 'invalid_credentials': return 'Check your email and password, or reset your password.';
    case 'email_address_invalid': return 'Check that your email address is correct.';
    case 'email_address_not_authorized': return 'This test project can only email approved addresses. Try the project owner’s email.';
    case 'weak_password': return 'Choose a longer password that you haven’t used before.';
    case 'same_password': return 'Choose a different password from your current one.';
    case 'email_exists': case 'user_already_exists': return 'Try signing in or resetting your password.';
    case 'over_email_send_rate_limit': return 'The email limit has been reached. Use your latest email or try again in an hour.';
    case 'over_request_rate_limit': return 'Too many attempts. Wait a minute and try again.';
    case 'otp_expired': case 'otp_disabled': return 'That code is invalid or expired. Use the latest email or request another.';
    case 'signup_disabled': return 'Registration is currently unavailable.';
    default: return (error as { status?: number })?.status === 429
      ? 'Too many attempts. Wait before trying again.'
      : 'We couldn’t complete that request. Check your connection and try again.';
  }
}

export function AuthForm({ recovery, linkError, cancelRecovery, passwordChanged, openDemo }: {
  openDemo: () => void;
  recovery: boolean; linkError: boolean; cancelRecovery: () => Promise<void>; passwordChanged: () => void;
}) {
  const [step, setStep] = useState<Step>(recovery ? 'newPassword' : 'login');
  const passwordField = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [usingCode, setUsingCode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(linkError ? 'This link expired or was opened on another device. Try signing in, or request a new email here.' : '');
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(Date.now);
  const lock = useRef(false);
  const remaining = Math.max(0, Math.ceil((until - now) / 1000));
  const address = email.trim().toLowerCase();
  const signup = step === 'register';
  const verifying = step === 'verify';
  const sent = verifying || step === 'recover';
  const fresh = signup || step === 'newPassword';
  const charactersLeft = Math.max(0, minimum - Array.from(password).length);
  useEffect(() => {
    if (until <= Date.now()) return;
    const timer = setInterval(() => {
      setNow(Date.now());
      if (Date.now() >= until) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [until]);

  function go(next: Step) {
    Keyboard.dismiss();
    setCode(''); setUsingCode(false); setMessage('');
    // Keep the entered password in memory only while waiting for the signup link.
    if (next !== 'verify') setPassword('');
    setStep(next);
  }

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    Keyboard.dismiss();
    setBusy(true); setMessage('');
    try { await action(); }
    catch (e) { setMessage(authMessage(e)); }
    finally { lock.current = false; setBusy(false); }
  }

  function sentEmail(next: 'verify' | 'recover') {
    const time = Date.now();
    setNow(time); setUntil(time + 60000);
    go(next);
  }

  async function sendRecovery() {
    const { error } = await supabase.auth.resetPasswordForEmail(address, { redirectTo });
    if (error) throw error;
    sentEmail('recover');
  }

  async function resend() {
    if (remaining) return;
    if (!verifying) return sendRecovery();
    const { error } = await supabase.auth.resend({ type: 'signup', email: address, options: { emailRedirectTo: redirectTo } });
    if (error) throw error;
    sentEmail('verify');
  }

  async function signIn() {
    const { error } = await supabase.auth.signInWithPassword({ email: address, password });
    if (error?.code === 'email_not_confirmed') {
      go('verify');
      setMessage('Your email is still unconfirmed. Open the latest link, then return here.');
    } else if (error) throw error;
  }

  async function submit() {
    if (step !== 'newPassword' && !emailPattern.test(address)) return setMessage('Enter a valid email address.');
    if (fresh && charactersLeft) return setMessage('Try a longer passphrase. A few words work well.');
    if (sent) {
      if (!usingCode) return signIn();
      const token = code.replace(/\s/g, '');
      if (!/^\d{6,10}$/.test(token)) return setMessage('Enter the numeric code from your email.');
      const { error } = await supabase.auth.verifyOtp({ email: address, token, type: verifying ? 'signup' : 'recovery' });
      if (error) throw error;
    } else if (step === 'forgot') {
      await sendRecovery();
    } else if (step === 'newPassword') {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword('');
      passwordChanged();
    } else if (signup) {
      const { data, error } = await supabase.auth.signUp({ email: address, password, options: { emailRedirectTo: redirectTo } });
      if (error) throw error;
      if (!data.session) sentEmail('verify');
    } else {
      if (!password) return setMessage('Enter your password.');
      await signIn();
    }
  }

  const [title, hint, button] = {
    login: ['Welcome back', 'Sign in to pick up where you left off.', 'Sign in'],
    register: ['Create your account', 'Start your training log.', 'Create account'],
    forgot: ['Reset your password', 'Enter your email to request a reset link.', 'Send reset link'],
    newPassword: ['Choose a password', 'Use a passphrase you haven’t used before.', 'Save new password'],
    verify: ['Check your email', `Open the confirmation link sent to ${address}. If you used another device, come back here after confirming.`, 'I’ve confirmed my email'],
    recover: ['Check your email', `If an account exists for ${address}, open the reset link on this device.`, ''],
  }[step];
  const send = () => void run(submit);
  return <Page step={step}>
    <Header title={title} hint={hint} />
    {!sent && step !== 'newPassword' && <Field label="Email" autoComplete="email" inputMode="email"
      value={email} editable={!busy} onChangeText={value => { setEmail(value); setMessage(''); }} placeholder="you@example.com"
      returnKeyType={step === 'forgot' ? 'send' : 'next'} submitBehavior={step === 'forgot' ? 'blurAndSubmit' : 'submit'}
      onSubmitEditing={step === 'forgot' ? send : () => passwordField.current?.focus()} />}
    {(fresh || step === 'login') && <Field ref={passwordField} key={step} secret label={step === 'newPassword' ? 'New password' : 'Password'}
      autoComplete={fresh ? 'new-password' : 'current-password'} value={password} editable={!busy} onChangeText={value => { setPassword(value); setMessage(''); }}
      placeholder={fresh ? 'Choose a passphrase' : 'Your password'} onSubmitEditing={send} returnKeyType="done" />}
    {fresh && <Text style={[s.body, { marginTop: -8, marginBottom: 12 }, !charactersLeft && { color: colors.ink }]}>
      {!password ? 'Use at least ' + minimum + ' characters.' : charactersLeft
        ? charactersLeft + (charactersLeft === 1 ? ' more character needed' : ' more characters needed')
        : '✓ Minimum length met'}
    </Text>}
    {step === 'login' && <View style={{ alignSelf: 'flex-end', marginTop: -13 }}>
      <Link title="Forgot password?" onPress={() => go('forgot')} disabled={busy} />
    </View>}
    {sent && usingCode && <Field autoFocus label="Email code" inputMode="numeric" autoComplete="one-time-code"
      value={code} onChangeText={setCode} editable={!busy} onSubmitEditing={send} />}
    <Notice message={message} />
    {(button || usingCode) ? <Primary title={usingCode ? 'Verify code' : button} onPress={send} busy={busy} /> : null}
    {sent && <>
      <Link title={usingCode ? 'Use the email link instead' : 'I received a code instead'} disabled={busy}
        onPress={() => { setUsingCode(!usingCode); setMessage(''); setCode(''); }} />
      <Link title={remaining ? `Resend email in ${remaining}s` : 'Resend email'} disabled={busy || remaining > 0} onPress={() => void run(resend)} />
      <Text style={[s.body, { textAlign: 'center', marginTop: 8 }]}>No email? Check spam and the address above.</Text>
    </>}
    <View style={s.footer}>
      {(signup || step === 'login') && <Text style={s.body}>{signup ? 'Already have an account?' : 'New to LetMeRep?'}</Text>}
      <Link disabled={busy} title={step === 'login' ? 'Create account' : signup ? 'Sign in' : 'Back to sign in'}
        onPress={() => recovery ? void run(cancelRecovery) : go(step === 'login' ? 'register' : 'login')} />
    </View>
    {__DEV__ && step === 'login' && !busy && <DemoButton open={openDemo} />}
  </Page>;
}
