import type { ContentDb } from './db.ts';
import { ContentError } from './ingest.ts';

export const CONTENT_TABLES = {
  story: 'stories',
  short: 'shorts',
  proverb: 'proverbs',
  phrase: 'phrases',
  fact: 'facts',
  person: 'people',
  collection: 'collections',
} as const;
export type ItemType = keyof typeof CONTENT_TABLES;

/**
 * Publishes (or unpublishes) one item by slug. Accepts "slug" or "type:slug".
 * The database refuses to publish anything without a reviewer and enough sources.
 */
export async function setPublished(db: ContentDb, target: string, published: boolean): Promise<{ type: ItemType; slug: string }> {
  const [first, second] = target.split(':');
  const slug = second ?? first!;
  const types = second ? [first as ItemType] : (Object.keys(CONTENT_TABLES) as ItemType[]);
  if (second && !(first! in CONTENT_TABLES)) {
    throw new ContentError([`"${first}" is not a content type. Use one of: ${Object.keys(CONTENT_TABLES).join(', ')}`]);
  }

  const matches: ItemType[] = [];
  for (const type of types) {
    const rows = await db.select(CONTENT_TABLES[type], { slug });
    if (rows.length > 0) matches.push(type);
  }
  if (matches.length === 0) throw new ContentError([`nothing found with the slug "${slug}". Has it been ingested?`]);
  if (matches.length > 1) {
    throw new ContentError([`"${slug}" is used by more than one type. Say which: ${matches.map((t) => `${t}:${slug}`).join(' or ')}`]);
  }

  const type = matches[0]!;
  await db.update(CONTENT_TABLES[type], { slug }, { is_published: published });
  return { type, slug };
}
