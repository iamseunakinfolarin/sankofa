import type { SupabaseClient } from '@supabase/supabase-js';
import { useCached } from './cache';
import type { SourceCitation } from './shorts';

export type Proverb = {
  id: string;
  slug: string;
  original_text: string;
  translation: string;
  meaning: string | null;
  story_text: string | null;
  /** The people the proverb comes from. Always shown. */
  people_group: string;
  /** A native-speaker reading. Empty until recordings are made. */
  audio_key: string | null;
  language_code: string;
  language_name: string;
  sources: SourceCitation[];
};

export type Phrase = {
  id: string;
  slug: string;
  original_text: string;
  literal_translation: string;
  usage_note: string | null;
  audio_key: string;
  audio_ms: number | null;
  speaker_credit: string;
  language_code: string;
  language_name: string;
};

export type Fact = {
  id: string;
  slug: string;
  text: string;
  pillar_slug: string;
  pillar_name: string;
  story_slug: string | null;
  story_title: string | null;
  sources: SourceCitation[];
};

export type PersonCard = {
  id: string;
  slug: string;
  name: string;
  born: string | null;
  died: string | null;
  is_living: boolean;
  summary: string | null;
  portrait_key: string | null;
  portrait_credit: string | null;
  country_code: string | null;
  country_name: string | null;
};

export type PersonPage = PersonCard & {
  is_featured: boolean;
  profile: string | null;
  sources: SourceCitation[];
  stories: { slug: string; title: string; summary: string | null; reading_minutes: number | null; collection_title: string | null }[];
  shorts: { slug: string; title: string; poster_key: string; duration_ms: number }[];
};

export async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

const one = <T,>(view: string, slug: string) => async (client: SupabaseClient) =>
  (await rows<T>(client.from(view).select('*').eq('slug', slug).limit(1)))[0] ?? null;

export const useProverbs = () =>
  useCached('proverbs', (client) => rows<Proverb>(client.from('proverbs_list').select('*').order('language_name').order('slug')));
export const useProverb = (slug: string) => useCached(`proverb:${slug}`, one<Proverb>('proverbs_list', slug));

export const usePhrases = () =>
  useCached('phrases', (client) => rows<Phrase>(client.from('phrases_list').select('*').order('language_name').order('slug')));
export const usePhrase = (slug: string) => useCached(`phrase:${slug}`, one<Phrase>('phrases_list', slug));

export const useFacts = () => useCached('facts', (client) => rows<Fact>(client.from('facts_list').select('*').order('slug')));

export const usePeople = () => useCached('people', (client) => rows<PersonCard>(client.from('people_list').select('*').order('name')));
export const usePerson = (slug: string) => useCached(`person:${slug}`, one<PersonPage>('person_page', slug));

/** "1900 to 1978", "born 1960", or nothing when no dates are known. */
export function lifeDates(person: { born: string | null; died: string | null; is_living: boolean }): string {
  if (person.born && person.died) return `${person.born} to ${person.died}`;
  if (person.born) return `born ${person.born}`;
  if (person.died) return `died ${person.died}`;
  return '';
}
