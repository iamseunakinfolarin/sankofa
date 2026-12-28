import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * A read-only client using the publishable key. It creates no session and stores
 * nothing: until the age screen exists (Phase 5) the app must not issue any
 * identifier, because a user may be under 13.
 */
export function createContentClient(url: string, publishableKey: string): SupabaseClient {
  return createClient(url, publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/** Media columns store keys, not URLs. */
export function mediaUrl(baseUrl: string | undefined, key: string | null): string | null {
  if (!baseUrl || !key) return null;
  return `${baseUrl.replace(/\/+$/, '')}/${key}`;
}
