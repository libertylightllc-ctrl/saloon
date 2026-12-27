/** Signing out always ends the session on this device, also when the server cannot be told (27 Dec 2026). */
import AsyncStorage from '@react-native-async-storage/async-storage';

import { signOutHere, supabase } from './supabase';

const KEY = supabase.auth['storageKey'];
const session = { access_token: 'a', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: 'u' } };
const signedIn = async () => (await supabase.auth.getSession()).data.session !== null;

beforeEach(async () => {
  await AsyncStorage.setItem(KEY, JSON.stringify(session));
  expect(await signedIn()).toBe(true);
});
afterAll(() => supabase.auth.stopAutoRefresh());

it.each([
  ['the server answers', () => Promise.resolve(new Response(null, { status: 204 }))],
  ['there is no internet', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['the server is down', () => Promise.resolve(new Response('{}', { status: 503 }))],
])('when %s', async (_, answer) => {
  jest.spyOn(supabase.auth.admin, 'signOut').mockImplementation(async () => {
    const res = await answer().catch((e: Error) => e);
    const ok = res instanceof Response && res.ok;
    return ok ? { data: null, error: null } : ({ data: null, error: new Error('AuthRetryableFetchError') } as never);
  });
  const events: string[] = [];
  const { data } = supabase.auth.onAuthStateChange((event) => void events.push(event));
  await signOutHere();
  expect(await signedIn()).toBe(false);
  expect(await AsyncStorage.getItem(KEY)).toBeNull();
  expect(events).toContain('SIGNED_OUT');
  data.subscription.unsubscribe();
});
