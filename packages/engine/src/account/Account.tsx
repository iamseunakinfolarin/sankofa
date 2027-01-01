import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';
import { appleSignIn, googleSignIn } from './providers';
import { ReaderProvider, useApp } from '../config/app';
import { identifyBuyer } from '../subscription/purchases';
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
  /** The signed-in reader's email. Null when not signed in, including a reader with only a hidden session. */
  email: string | null;
  /** The reader's client and id when there is any session, hidden or signed in. */
  session: { client: SupabaseClient; userId: string } | null;
  /** What the server last said about this reader's access. For display; the server decides. */
  access: { subscribed: boolean; endsAt: string | null };
  /** Asks the server again. Resolves to whether the reader is subscribed. */
  refreshAccess: () => Promise<boolean>;
  /** The last attempt to reach the account failed, so changes are waiting on this phone. */
  waiting: boolean;
  /** Emails a six-digit code. Returns a message for the reader when it could not be sent. */
  requestCode: (email: string) => Promise<string | null>;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  /** Sign in with Apple or Google. Null when it worked, '' when the reader backed out, otherwise what to tell them. */
  signInWith: (provider: 'apple' | 'google') => Promise<string | null>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<string | null>;
};

const OFF: Account = {
  available: false,
  email: null,
  session: null,
  access: { subscribed: false, endsAt: null },
  refreshAccess: async () => false,
  waiting: false,
  requestCode: async () => 'Sign-in is not available.',
  verifyCode: async () => 'Sign-in is not available.',
  signInWith: async () => 'Sign-in is not available.',
  signOut: async () => {},
  deleteAccount: async () => 'Sign-in is not available.',
};

const AccountContext = createContext<Account>(OFF);

export const useAccount = () => useContext(AccountContext);

export function AccountProvider({ children }: { children: ReactNode }) {
  const app = useApp();
  const { supabaseUrl, supabasePublishableKey } = app.backend;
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

  const [user, setUser] = useState<{ id: string; email: string | null; hidden: boolean } | null>(null);
  // The reader as an account holder. A hidden session is not an account: nothing of theirs is synced.
  const member = user && !user.hidden ? user : null;
  const [access, setAccess] = useState<Account['access']>({ subscribed: false, endsAt: null });
  const [waiting, setWaiting] = useState(false);
  const running = useRef(false);
  const again = useRef(false);

  const sync = useCallback(async () => {
    if (!client || !member) return;
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    try {
      do {
        again.current = false;
        await syncOnce(client, member.id);
      } while (again.current);
      setWaiting(false);
    } catch {
      // Offline, or the server could not be reached. The changes stay on the phone and go next time.
      setWaiting(true);
    } finally {
      running.current = false;
    }
  }, [client, member]);

  useEffect(() => {
    if (!client) {
      setUser(null);
      return;
    }
    const { data } = client.auth.onAuthStateChange((_event, session) => {
      setUser((current) => {
        const next = session?.user ? { id: session.user.id, email: session.user.email ?? null, hidden: session.user.is_anonymous === true } : null;
        return current?.id === next?.id && current?.email === next?.email ? current : next;
      });
    });
    return () => data.subscription.unsubscribe();
  }, [client]);

  // The hidden session: a random id with no email, so the server can count free Shorts.
  // If the server refuses (the setting is off), the app counts on the phone instead.
  const startHidden = useCallback(async () => {
    if (!client || !app.hiddenSession) return;
    const { data } = await client.auth.getSession();
    if (!data.session) await client.auth.signInAnonymously().catch(() => {});
  }, [client, app.hiddenSession]);
  useEffect(() => {
    void startHidden();
  }, [startHidden]);

  const userId = user?.id ?? null;
  const refreshAccess = useCallback(async () => {
    if (!client || !userId) {
      setAccess({ subscribed: false, endsAt: null });
      return false;
    }
    const { data, error } = await client.rpc('access_status');
    if (error || !data) return false;
    const next = data as { subscribed: boolean; ends_at: string | null };
    setAccess((current) =>
      current.subscribed === next.subscribed && current.endsAt === next.ends_at ? current : { subscribed: next.subscribed, endsAt: next.ends_at },
    );
    return next.subscribed;
  }, [client, userId]);
  useEffect(() => {
    void refreshAccess();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshAccess();
    });
    return () => sub.remove();
  }, [refreshAccess]);

  // The store knows the buyer by their account id, so a purchase reaches the right reader.
  const memberId = member?.id ?? null;
  useEffect(() => {
    void identifyBuyer(app.purchases, memberId);
  }, [app.purchases, memberId]);

  // Sync at sign-in, when the app comes back to the front, once a minute, and shortly after any change on this phone.
  useEffect(() => {
    if (!client || !member) return;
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
  }, [client, member, sync]);

  // The static demo has no server to ask, and shows everything.
  const demo = Boolean(supabaseUrl?.startsWith('/'));
  const value = useMemo<Account>(() => {
    if (!client) return demo ? { ...OFF, access: { subscribed: true, endsAt: null } } : OFF;
    const forget = () => {
      clearAccountFromDevice();
      // Today still counts as a day opened on this phone.
      setDeviceValue('days', [localDay()]);
    };
    // After any sign-in: the account's only profile data is the age group. The hidden reader
    // this phone had until now is removed, so one person is not counted as two; what the
    // phone remembers is sent again for the account.
    const settle = async (before: Session | null, id: string) => {
      await client.from('profiles').upsert({ user_id: id, age_band: '13_plus' }, { onConflict: 'user_id', ignoreDuplicates: true });
      if (before?.user.is_anonymous && before.user.id !== id) {
        const old = createClient(supabaseUrl!, supabasePublishableKey!, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
          global: { headers: { Authorization: `Bearer ${before.access_token}` } },
        });
        void old.rpc('delete_my_account').then(() => {}, () => {});
      }
    };
    return {
      available: true,
      email: member ? (member.email ?? '') : null,
      session: userId ? { client, userId } : null,
      access,
      refreshAccess,
      waiting,
      requestCode: async (email) => {
        const { error } = await client.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
        return error ? reason(error.message) : null;
      },
      verifyCode: async (email, code) => {
        const before = (await client.auth.getSession()).data.session;
        const { data, error } = await client.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error || !data.user) return 'That code did not work. Check it, or ask for a new one.';
        await settle(before, data.user.id);
        return null;
      },
      signInWith: async (provider) => {
        const before = (await client.auth.getSession()).data.session;
        try {
          const user = await (provider === 'apple' ? appleSignIn(client) : googleSignIn(client));
          if (!user) return '';
          await settle(before, user.id);
          return null;
        } catch {
          return 'That did not work. Try again, or use your email.';
        }
      },
      signOut: async () => {
        await client.auth.signOut({ scope: 'local' });
        forget();
        void startHidden();
      },
      deleteAccount: async () => {
        const { error } = await client.rpc('delete_my_account');
        if (error) return 'The account could not be deleted. Check your connection and try again.';
        await client.auth.signOut({ scope: 'local' }).catch(() => {});
        forget();
        void startHidden();
        return null;
      },
    };
  }, [client, demo, member, userId, access, refreshAccess, startHidden, waiting]);

  const reader = useMemo(() => ({ client, version: `${userId ?? ''}:${access.subscribed}` }), [client, userId, access.subscribed]);

  return (
    <AccountContext.Provider value={value}>
      <ReaderProvider value={reader}>{children}</ReaderProvider>
    </AccountContext.Provider>
  );
}

function reason(message: string): string {
  if (/rate|too many|seconds/i.test(message)) return 'Too many codes were asked for. Wait a minute and try again.';
  if (/invalid|valid email/i.test(message)) return 'That does not look like an email address.';
  return 'The code could not be sent. Check your connection and try again.';
}
