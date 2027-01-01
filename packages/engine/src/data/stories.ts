import type { SupabaseClient } from '@supabase/supabase-js';
import { useCached } from './cache';
import type { SourceCitation } from './shorts';

export type CollectionItem = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_key: string | null;
  cover_credit: string | null;
  pillar_slug: string;
  pillar_name: string;
  pillar_sort_order: number;
  story_count: number;
};

export type StoryListing = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  reading_minutes: number | null;
  sort_order: number;
  is_free: boolean;
  pillar_slug: string;
  pillar_name: string;
  collection_slug: string | null;
  collection_title: string | null;
  /** This reader may not read the text yet. Missing in listings that do not say. */
  is_locked?: boolean;
};

export type StoryBlock =
  | { id: string; type: 'heading' | 'paragraph' | 'quote'; text: string }
  | {
      id: string;
      type: 'image';
      image_key: string;
      width: number;
      height: number;
      alt: string;
      caption: string | null;
      credit: string | null;
      /** Generated or drawn art. Always labeled, never shown as a photograph. */
      is_illustration: boolean;
    };

export type StoryTag = { type: 'country' | 'era' | 'person'; slug: string; name: string };

export type StoryPage = StoryListing & {
  /** When the story is locked, only its opening. */
  blocks: StoryBlock[] | null;
  tags: StoryTag[];
  sources: SourceCitation[];
  short: { slug: string; title: string; poster_key: string; duration_ms: number } | null;
  /** Proverbs linked to the story. Missing in copies saved before proverbs existed. */
  proverbs?: { slug: string; original_text: string; translation: string }[];
};

async function rows<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

const fetchCollections = (client: SupabaseClient) =>
  rows<CollectionItem>(client.from('collections_list').select('*').order('pillar_sort_order').order('sort_order').order('title'));

export function useCollections() {
  return useCached('collections', fetchCollections);
}

/** The stories of one collection, in reading order. */
export function useCollectionStories(collectionSlug: string | null) {
  return useCached(collectionSlug ? `collection:${collectionSlug}` : null, (client) =>
    rows<StoryListing>(client.from('stories_catalog').select('*').eq('collection_slug', collectionSlug!).order('sort_order')),
  );
}

/** One story with its text, tags, sources and Short. Null when there is no such published story. */
export function useStory(slug: string) {
  return useCached(`story:${slug}`, async (client) => {
    const found = await rows<StoryPage>(client.from('story_page').select('*').eq('slug', slug).limit(1));
    return found[0] ?? null;
  });
}
