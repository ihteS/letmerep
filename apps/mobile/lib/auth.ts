import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';

// Supabase's PKCE flow needs WebCrypto on Android, including in Hermes.
if (!globalThis.crypto) Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
if (!globalThis.crypto.getRandomValues) Object.assign(globalThis.crypto, { getRandomValues: Crypto.getRandomValues });
if (!globalThis.crypto.subtle) {
  Object.assign(globalThis.crypto, { subtle: {
    digest(algorithm: string, bytes: Uint8Array<ArrayBuffer>) {
      if (algorithm !== 'SHA-256') throw new Error('Unsupported digest');
      return Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes);
    },
  } });
}

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) throw new Error('Set the mobile environment variables');

// A generation marker makes interrupted writes fail closed. The Supabase
// session stays in the device keystore and never enters the owner SQLite DB.
const storage = {
  async getItem(name: string) {
    const count = Number(await SecureStore.getItemAsync(name + '.count'));
    if (!Number.isInteger(count) || count < 1 || count > 20) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(name + '.' + i)));
    return parts.every((part) => part !== null) ? parts.join('') : null;
  },
  async setItem(name: string, value: string) {
    const chunks = value.match(/[\s\S]{1,1500}/g) ?? [];
    if (chunks.length > 20) throw new Error('Session exceeds secure storage limit');
    await SecureStore.deleteItemAsync(name + '.count');
    await Promise.all(chunks.map((chunk, i) => SecureStore.setItemAsync(name + '.' + i, chunk)));
    await SecureStore.setItemAsync(name + '.count', String(chunks.length));
  },
  async removeItem(name: string) {
    const count = Number(await SecureStore.getItemAsync(name + '.count'));
    await SecureStore.deleteItemAsync(name + '.count');
    if (Number.isInteger(count) && count > 0 && count <= 20)
      await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(name + '.' + i)));
  },
};

export const redirectTo = 'letmerep://auth/callback';
export const supabase = createClient(url, key, {
  auth: { storage, flowType: 'pkce', autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export async function api(path: string, options: RequestInit = {}, expectedOwner?: string) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error('Sign in required');
  if (expectedOwner && data.session.user.id !== expectedOwner) throw new ApiError(401);
  const endpoint = process.env.EXPO_PUBLIC_API_URL;
  if (!endpoint) throw new Error('Set EXPO_PUBLIC_API_URL');
  const response = await fetch(endpoint + path, {
    ...options,
    headers: {
      ...(options.body != null ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${data.session.access_token}`,
      ...options.headers,
    },
  });
  if (!response.ok) throw new ApiError(response.status);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export class ApiError extends Error {
  constructor(readonly status: number) { super(`API ${status}`); }
}
