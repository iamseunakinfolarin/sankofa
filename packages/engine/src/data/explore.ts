import { useCached } from './cache';
import { rows } from './daily';

export type ExploreKind = 'pillar' | 'country' | 'era' | 'person';

export type ExploreChoice = { kind: ExploreKind; slug: string; name: string; sort_order: number; item_count: number };

export type ExploreItem = {
  tag_kind: ExploreKind;
  tag_slug: string;
  item_type: 'story' | 'short' | 'fact' | 'person';
  item_id: string;
  item_slug: string;
  title: string;
  detail: string | null;
  media_key: string | null;
};

/** Every choice Explore offers. Only choices with something published are listed. */
export const useExploreIndex = () =>
  useCached('explore', (client) => rows<ExploreChoice>(client.from('explore_index').select('*').order('sort_order').order('name')));

/** Everything gathered under one pillar, country or era. */
export const useExploreItems = (kind: string, slug: string) =>
  useCached(`explore:${kind}:${slug}`, (client) =>
    rows<ExploreItem>(client.from('explore_items').select('*').eq('tag_kind', kind).eq('tag_slug', slug).order('title')),
  );
