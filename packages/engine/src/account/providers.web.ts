import type { SupabaseClient, User } from '@supabase/supabase-js';

// The web build signs in with the email code only.
export async function appleSignIn(_client: SupabaseClient): Promise<User | null> {
  return null;
}
export async function appleAvailable(): Promise<boolean> {
  return false;
}
export async function googleSignIn(_client: SupabaseClient): Promise<User | null> {
  return null;
}
