import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useApp } from '../config/app';
import { useAgeBand } from '../device/age';
import { localDay } from '../device/day';
import { onDeviceChange, setDeviceValue } from '../device/store';
import { clearAccountFromDevice, syncOnce } from './sync';

// Optional sign-in for readers aged 13 and over. In kid-safe mode none of this
// exists: no client that can hold a session is ever created, so the app cannot
// sign in, cannot be given an identifier and cannot write to the server.

export type Account = {
  /** False in kid-safe mode, in the static demo, and when no content server is configured. */
  available: boolean;
  email: string | null;
  /** The last attempt to reach the account failed, so changes are waiting on this phone. */
  waiting: boolean;
  /** Emails a six-digit code. Returns a message for the reader when it could not be sent. */
  requestCode: (email: string) => Promise<string | null>;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
};

const OFF: Account = {
  available: false,
  email: null,
  waiting: false,
  requestCode: async () => 'Sign-in is not available.',
  verifyCode: async () => 'Sign-in is not available.',
  signOut: async () => {},
  deleteAccount: async () => 'Sign-in is not available.',
};

const AccountContext = createContext<Account>(OFF);

export const useAccount = () => useContext(AccountContext);

export function AccountProvider({ children }: { children: ReactNode }) {
  const { supabaseUrl, supabasePublishableKey } = useApp().backend;
  const [band] = useAgeBand();
  // A URL starting with "/" is the static demo, which has no accounts.
  const allowed = band === '13_plus' && Boolean(supabaseUrl && supabasePublishableKey) && !supabaseUrl!.startsWith('/');

  const client = useMemo<SupabaseClient | null>(
    () =>
      allowed
        ? createClient(supabaseUrl!, supabasePublishableKey!, {
            auth: { storage: AsyncStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
          })
        : null,
    [allowed, supabaseUrl, supabasePublishableKey],
  );

  const [user, setUser] = useState<{ id: string; email: string | null } | null>(null);
  const [waiting, setWaiting] = useState(false);
  const running = useRef(false);
  const again = useRef(false);

  const sync = useCallback(async () => {
    if (!client || !user) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        again.current = false;
        await syncOnce(client, user.id);
      } while (again.current);
      setWaiting(false);
    } catch {
      // Offline, or the server could not be reached. The changes stay on the phone and go next time.
      setWaiting(true);
    } finally {
      running.current = false;
    }
  }, [client, user]);

  useEffect(() => {
    if (!client) {
      setUser(null);
      return;
    }
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUser((current) => {
        const next = session?.user ? { id: session.user.id, email: session.user.email ?? null } : null;
        return current?.id === next?.id && current?.email === next?.email ? current : next;
      });
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  // Sync at sign-in, when the app comes back to the front, once a minute, and shortly after any change on this phone.
  useEffect(() => {
    if (!client || !user) return;
    void sync();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const stop = onDeviceChange(() => {
      if (running.current) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void sync(), 1200);
    });
    const tick = setInterval(() => void sync(), 60_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void sync();
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
      clearInterval(tick);
      sub.remove();
    };
  }, [client, user, sync]);

  const value = useMemo<Account>(() => {
    if (!client) return OFF;
    const forget = () => {
      clearAccountFromDevice();
      // Today still counts as a day opened on this phone.
      setDeviceValue('days', [localDay()]);
    };
    return {
      available: true,
      email: user ? (user.email ?? '') : null,
      waiting,
      requestCode: async (email) => {
        const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
        return error ? reason(error.message) : null;
      },
      verifyCode: async (email, code) => {
        const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error || !data.user) return 'That code did not work. Check it, or ask for a new one.';
        // The account's only profile data: the age group.
        await client.from('profiles').upsert({ user_id: data.user.id, age_band: '13_plus' }, { onConflict: 'user_id', ignoreDuplicates: true });
        return null;
      },
      signOut: async () => {
        await client.auth.signOut({ scope: 'local' });
        forget();
      },
      deleteAccount: async () => {
        const { error } = await client.rpc('delete_my_account');
        if (error) return 'The account could not be deleted. Check your connection and try again.';
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
        forget();
        return null;
      },
    };
  }, [client, user, waiting]);

  return <AccountContext.Provider value={value}>{children}</AccountContext.Provider>;
}

function reason(message: string): string {
  if (/rate|too many|seconds/i.test(message)) return 'Too many codes were asked for. Wait a minute and try again.';
  if (/invalid|valid email/i.test(message)) return 'That does not look like an email address.';
  return 'The code could not be sent. Check your connection and try again.';
}
