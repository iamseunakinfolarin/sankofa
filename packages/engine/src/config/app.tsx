import { createContext, useContext, useMemo, type ReactNode } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createContentClient } from '../data/client';
import type { Theme } from '../theme/theme';

export type TabName = 'today' | 'shorts' | 'stories' | 'explore';

/**
 * Everything that makes one app different from the next. A new Prime Sphere app
 * is a new AppConfig plus new content; the engine does not change.
 */
export type AppConfig = {
  /** Display name. The only place the name comes from. */
  name: string;
  /** The tab the app opens on. */
  initialTab: TabName;
  theme: Theme;
  /** Font files, keyed by the family names used in `theme.fonts`. */
  fonts: Record<string, number | string>;
  backend: {
    supabaseUrl: string | undefined;
    supabasePublishableKey: string | undefined;
    /** https:// plus the media domain. Media columns store keys; this turns a key into a URL. */
    mediaBaseUrl: string | undefined;
    /** Base URL of the share-link web site. */
    shareBaseUrl: string | undefined;
  };
  /**
   * Readers aged 13 and over who have not signed in get a session with a random id and
   * nothing else, so the server can count free Shorts. Never created in kid-safe mode.
   */
  hiddenSession: boolean;
  /** RevenueCat's public app keys. Missing until the stores are set up. */
  purchases: { iosApiKey: string | undefined; androidApiKey: string | undefined };
  /** Where crash reports go. Missing means no crash reporting. Never used in kid-safe mode. */
  crashReports: { dsn: string | undefined };
  /** Sign-in choices beside the email code. Off until the store accounts and Supabase providers are set up. */
  signIn: { apple: boolean; google: boolean };
  /** Links shown on the paywall and in Profile. Missing until the pages exist. */
  legal: { privacyUrl?: string; termsUrl?: string };
  /** The youngest age at which a reader may have an account. Younger readers get kid-safe mode. */
  minimumAccountAge: number;
  /** Free limits. Counted on the server from Phase 6; listed here so each app can set its own. */
  limits: { freeShortsPerDay: number };
  prices: { monthlyUsd: number; annualUsd: number; annualTrialDays: number };
  /** Store product ids. Null until the stores are set up. */
  productIds: { monthly: string; annual: string } | null;
};

export function defineApp(config: AppConfig): AppConfig {
  if (!config.name) {
    throw new Error('The app has no name. Set EXPO_PUBLIC_APP_NAME in .env.local at the top of the repo.');
  }
  return config;
}

type AppContextValue = { app: AppConfig; client: SupabaseClient | null };

/**
 * The reader's own client, when there is one (13 and over only). Content is read through
 * it so the server knows whose access to check. `version` changes when the reader or
 * their access changes, and content is then read again.
 */
type Reader = { client: SupabaseClient | null; version: string };
const ReaderContext = createContext<Reader>({ client: null, version: '' });
export const ReaderProvider = ReaderContext.Provider;
export const useReaderVersion = () => useContext(ReaderContext).version;

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ app, children }: { app: AppConfig; children: ReactNode }) {
  const value = useMemo<AppContextValue>(() => {
    const { supabaseUrl, supabasePublishableKey } = app.backend;
    return {
      app,
      client: supabaseUrl && supabasePublishableKey ? createContentClient(supabaseUrl, supabasePublishableKey) : null,
    };
  }, [app]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function useAppContext(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside <AppRoot>');
  return value;
}

export function useApp(): AppConfig {
  return useAppContext().app;
}

/** The client content is read with: the reader's own when they have a session, otherwise the read-only one. Null when the backend settings are missing. */
export function useContentClient(): SupabaseClient | null {
  const reader = useContext(ReaderContext).client;
  const content = useAppContext().client;
  return reader ?? content;
}
