import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { createClient } from '@supabase/supabase-js';
import 'react-native-url-polyfill/auto';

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

export const supabase = createClient(url, key, {
  auth: { storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase.auth.startAutoRefresh();
  else supabase.auth.stopAutoRefresh();
});

export async function api(path: string, options: RequestInit = {}) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) throw new Error('Sign in required');
  const endpoint = process.env.EXPO_PUBLIC_API_URL;
  if (!endpoint) throw new Error('Set EXPO_PUBLIC_API_URL');
  const response = await fetch(endpoint + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}`, ...options.headers },
  });
  if (!response.ok) throw new Error(`API ${response.status}: ${await response.text()}`);
  return response.json();
}
