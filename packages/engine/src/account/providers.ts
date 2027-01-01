import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import type { SupabaseClient, User } from '@supabase/supabase-js';

// Sign in with Apple and with Google. Both end with a Supabase session, like the email code.
// Each returns the user, null when the reader backed out, or throws when it failed.

/** Apple's own sheet. iPhone only. */
export async function appleSignIn(client: SupabaseClient): Promise<User | null> {
  let token: string | null;
  try {
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL] });
    token = credential.identityToken;
  } catch (error) {
    if ((error as { code?: string }).code === 'ERR_REQUEST_CANCELED') return null;
    throw error;
  }
  if (!token) throw new Error('no token');
  const { data, error } = await client.auth.signInWithIdToken({ provider: 'apple', token });
  if (error || !data.user) throw error ?? new Error('no user');
  return data.user;
}

export async function appleAvailable(): Promise<boolean> {
  return Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync().catch(() => false));
}

/** Google's page in the phone's browser sheet, which hands the session back to the app. */
export async function googleSignIn(client: SupabaseClient): Promise<User | null> {
  const redirectTo = Linking.createURL('sign-in');
  const { data, error } = await client.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data.url) throw error ?? new Error('no address');
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== 'success') return null;
  const values = new URLSearchParams(result.url.split('#')[1] ?? '');
  const access_token = values.get('access_token');
  const refresh_token = values.get('refresh_token');
  if (!access_token || !refresh_token) throw new Error('no session');
  const session = await client.auth.setSession({ access_token, refresh_token });
  if (session.error || !session.data.user) throw session.error ?? new Error('no user');
  return session.data.user;
}
