import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { staticBackendFetch } from './staticBackend';

/**
 * A read-only client using the publishable key. It creates no session and stores
 * nothing: until the age screen exists (Phase 5) the app must not issue any
 * identifier, because a user may be under 13.
 */
export function createContentClient(url: string, publishableKey: string): SupabaseClient {
  return createClient(sameOrigin(url), publishableKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    // A URL starting with "/" is the static web demo: its content is plain files on the same site.
    ...(url.startsWith('/') ? { global: { fetch: staticBackendFetch } } : {}),
  });
}

/**
 * On the web, a URL that starts with "/" means "the site this page came from".
 * The static web demo uses it so one build works on any domain.
 */
function sameOrigin(url: string): string {
  if (!url.startsWith('/') || typeof window === 'undefined' || !window.location?.origin) return url;
  return window.location.origin + url.replace(/\/+$/, '');
}

/** Media columns store keys, not URLs. */
export function mediaUrl(baseUrl: string | undefined, key: string | null): string | null {
  if (!baseUrl || !key) return null;
  return `${baseUrl.replace(/\/+$/, '')}/${key}`;
}
