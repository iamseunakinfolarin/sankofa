import type { SupabaseClient } from '@supabase/supabase-js';
import type { ReadingMark, SavedQuote, SavedStory } from '../device/reading';
import type { SavedItem } from '../device/saved';
import { deviceReady, getDeviceValue, setDeviceValue } from '../device/store';
import { plainText } from '../shared/RichText';

// Copies a signed-in reader's saves, likes, progress and days opened between this
// phone and their account. Only ever runs for a reader aged 13 or over who chose
// to sign in.
//
// It works by comparing three things: what is on the phone now, what is on the
// account now, and what both held after the last sync ("base"). Something on the
// phone but not in base was added here; something in base but not on the phone
// was removed here. So changes made offline are simply found at the next sync.

export type Snapshot = {
  /** "<type>|<item id>|<block id>". The block id is empty except for a saved quote. */
  saves: string[];
  /** "<type>|<item id>" */
  likes: string[];
  /** By story id. */
  reading: Record<string, { position: number; done: boolean }>;
  /** Ids of Shorts watched to the end. */
  watched: string[];
  days: string[];
  /** Favorite language code. */
  language: string | null;
};

export const EMPTY: Snapshot = { saves: [], likes: [], reading: {}, watched: [], days: [], language: null };

/** Device values that belong to the account. Cleared from the phone at sign-out. */
export const ACCOUNT_VALUES = [
  'saved:stories', 'saved:quotes', 'saved:items', 'save:short', 'like:short', 'reading', 'done:short', 'days', 'favoriteLanguage',
  'sync:base', 'sync:hidden',
];

const mergeSet = (base: string[], local: string[], remote: string[]) => {
  const b = new Set(base), l = new Set(local);
  const out = new Set(remote);
  for (const key of l) if (!b.has(key)) out.add(key);
  for (const key of b) if (!l.has(key)) out.delete(key);
  return [...out].sort();
};

/** What both sides should hold, given the last agreed state and each side now. */
export function merge(base: Snapshot, local: Snapshot, remote: Snapshot): Snapshot {
  const reading: Snapshot['reading'] = {};
  for (const id of new Set([...Object.keys(local.reading), ...Object.keys(remote.reading)])) {
    const a = local.reading[id], b = remote.reading[id];
    // The furthest point wins, and a finished story stays finished.
    reading[id] = { position: Math.max(a?.position ?? 0, b?.position ?? 0), done: Boolean(a?.done || b?.done) };
  }
  return {
    saves: mergeSet(base.saves, local.saves, remote.saves),
    likes: mergeSet(base.likes, local.likes, remote.likes),
    reading,
    watched: [...new Set([...local.watched, ...remote.watched])].sort(),
    days: [...new Set([...local.days, ...remote.days])].sort(),
    language: local.language !== base.language ? local.language : remote.language,
  };
}

/** What is on the phone now. Items saved before they carried a server id are left alone. */
function readDevice(): Snapshot {
  const saves: string[] = [...getDeviceValue<string[]>('sync:hidden', [])];
  for (const s of getDeviceValue<SavedStory[]>('saved:stories', [])) if (s.id) saves.push(`story|${s.id}|`);
  for (const q of getDeviceValue<SavedQuote[]>('saved:quotes', [])) if (q.storyId) saves.push(`story|${q.storyId}|${q.blockId}`);
  for (const i of getDeviceValue<SavedItem[]>('saved:items', [])) if (i.id) saves.push(`${i.type}|${i.id}|`);
  for (const id of getDeviceValue<string[]>('save:short', [])) saves.push(`short|${id}|`);
  const reading: Snapshot['reading'] = {};
  for (const mark of Object.values(getDeviceValue<Record<string, ReadingMark>>('reading', {}))) {
    if (mark.id) reading[mark.id] = { position: mark.position, done: mark.done };
  }
  return {
    saves: [...new Set(saves)].sort(),
    likes: getDeviceValue<string[]>('like:short', []).map((id) => `short|${id}`).sort(),
    reading,
    watched: [...getDeviceValue<string[]>('done:short', [])].sort(),
    days: [...getDeviceValue<string[]>('days', [])].sort(),
    language: getDeviceValue<string | null>('favoriteLanguage', null),
  };
}

async function all<T>(query: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

type Languages = { id: string; code: string }[];

async function readAccount(client: SupabaseClient, languages: Languages): Promise<Snapshot> {
  const [saves, likes, reading, watched, days, profile] = await Promise.all([
    all<{ item_type: string; item_id: string; block_id: string }>(client.from('saves').select('item_type,item_id,block_id')),
    all<{ item_type: string; item_id: string }>(client.from('likes').select('item_type,item_id')),
    all<{ story_id: string; position: number; completed_at: string | null }>(client.from('reading_progress').select('story_id,position,completed_at')),
    all<{ short_id: string }>(client.from('watch_progress').select('short_id').not('completed_at', 'is', null)),
    all<{ date: string }>(client.from('daily_opens').select('date')),
    all<{ favorite_language_id: string | null }>(client.from('profiles').select('favorite_language_id')),
  ]);
  return {
    saves: saves.map((s) => `${s.item_type}|${s.item_id}|${s.block_id}`).sort(),
    likes: likes.map((l) => `${l.item_type}|${l.item_id}`).sort(),
    reading: Object.fromEntries(reading.map((r) => [r.story_id, { position: Number(r.position), done: r.completed_at !== null }])),
    watched: watched.map((w) => w.short_id).sort(),
    days: days.map((d) => d.date.slice(0, 10)).sort(),
    language: languages.find((l) => l.id === profile[0]?.favorite_language_id)?.code ?? null,
  };
}

const done = async (query: PromiseLike<{ error: { message: string } | null }>) => {
  const { error } = await query;
  if (error) throw new Error(error.message);
};

/** Sends the account whatever it is missing, and removes what was removed. */
async function writeAccount(client: SupabaseClient, userId: string, remote: Snapshot, want: Snapshot, languages: Languages): Promise<void> {
  const has = new Set(remote.saves), wanted = new Set(want.saves);
  const row = (key: string) => {
    const [item_type, item_id, block_id] = key.split('|');
    return { user_id: userId, item_type: item_type!, item_id: item_id!, block_id: block_id ?? '' };
  };
  const addSaves = want.saves.filter((k) => !has.has(k)).map(row);
  if (addSaves.length) await done(client.from('saves').upsert(addSaves, { ignoreDuplicates: true }));
  for (const key of remote.saves.filter((k) => !wanted.has(k))) {
    const r = row(key);
    await done(client.from('saves').delete().eq('item_type', r.item_type).eq('item_id', r.item_id).eq('block_id', r.block_id));
  }

  const liked = new Set(remote.likes), wantLiked = new Set(want.likes);
  const like = (key: string) => ({ user_id: userId, item_type: key.split('|')[0]!, item_id: key.split('|')[1]! });
  const addLikes = want.likes.filter((k) => !liked.has(k)).map(like);
  if (addLikes.length) await done(client.from('likes').upsert(addLikes, { ignoreDuplicates: true }));
  for (const key of remote.likes.filter((k) => !wantLiked.has(k))) {
    await done(client.from('likes').delete().eq('item_type', like(key).item_type).eq('item_id', like(key).item_id));
  }

  const now = new Date().toISOString();
  const marks = Object.entries(want.reading)
    .filter(([id, m]) => remote.reading[id]?.position !== m.position || remote.reading[id]?.done !== m.done)
    .map(([story_id, m]) => ({ user_id: userId, story_id, position: m.position, completed_at: m.done ? now : null, updated_at: now }));
  if (marks.length) await done(client.from('reading_progress').upsert(marks));

  const seen = new Set(remote.watched);
  const watched = want.watched.filter((id) => !seen.has(id)).map((short_id) => ({ user_id: userId, short_id, completed_at: now, updated_at: now }));
  if (watched.length) await done(client.from('watch_progress').upsert(watched));

  const counted = new Set(remote.days);
  const days = want.days.filter((d) => !counted.has(d)).map((date) => ({ user_id: userId, date }));
  if (days.length) await done(client.from('daily_opens').upsert(days, { ignoreDuplicates: true }));

  if (want.language !== remote.language) {
    const id = languages.find((l) => l.code === want.language)?.id ?? null;
    await done(client.from('profiles').update({ favorite_language_id: id }).eq('user_id', userId));
  }
}

const byId = async <T extends { id: string }>(client: SupabaseClient, view: string, columns: string, ids: string[]): Promise<Map<string, T>> =>
  ids.length ? new Map((await all<T>(client.from(view).select(columns).in('id', ids))).map((r) => [r.id, r])) : new Map();

/**
 * Makes the phone hold `want`. Items that arrived from another phone need their
 * titles and text, which are read from the published content. An item that is no
 * longer published cannot be shown; it is remembered as "hidden" so that it is
 * not mistaken for something the reader removed here.
 */
async function writeDevice(client: SupabaseClient, want: Snapshot): Promise<void> {
  const keys = want.saves.map((k) => k.split('|') as [string, string, string]);
  const stories = getDeviceValue<SavedStory[]>('saved:stories', []);
  const quotes = getDeviceValue<SavedQuote[]>('saved:quotes', []);
  const items = getDeviceValue<SavedItem[]>('saved:items', []);
  const marks = getDeviceValue<Record<string, ReadingMark>>('reading', {});
  const markById = new Map(Object.entries(marks).filter(([, m]) => m.id).map(([slug, m]) => [m.id!, { slug, mark: m }]));

  const haveStory = new Set(stories.map((s) => s.id));
  const haveQuote = new Set(quotes.map((q) => `${q.storyId}|${q.blockId}`));
  const haveItem = new Set(items.map((i) => `${i.type}|${i.id}`));
  const needStories = keys.filter(([t, id, b]) => t === 'story' && !b && !haveStory.has(id)).map(([, id]) => id);
  const needQuotes = keys.filter(([t, id, b]) => t === 'story' && b && !haveQuote.has(`${id}|${b}`));
  const needMarks = Object.keys(want.reading).filter((id) => !markById.has(id));
  const need = (type: string) => keys.filter(([t, id]) => t === type && !haveItem.has(`${t}|${id}`)).map(([, id]) => id);

  type Listing = { id: string; slug: string; title: string; collection_slug: string | null; collection_title: string | null };
  type Page = { id: string; slug: string; title: string; blocks: { id: string; text?: string }[] | null };
  const [listing, pages, proverbs, phrases, facts] = await Promise.all([
    byId<Listing>(client, 'stories_list', 'id,slug,title,collection_slug,collection_title', [...new Set([...needStories, ...needMarks])]),
    byId<Page>(client, 'story_page', 'id,slug,title,blocks', [...new Set(needQuotes.map(([, id]) => id))]),
    byId<{ id: string; slug: string; original_text: string; translation: string }>(client, 'proverbs_list', 'id,slug,original_text,translation', need('proverb')),
    byId<{ id: string; slug: string; original_text: string; literal_translation: string }>(client, 'phrases_list', 'id,slug,original_text,literal_translation', need('phrase')),
    byId<{ id: string; slug: string; text: string }>(client, 'facts_list', 'id,slug,text', need('fact')),
  ]);

  const wanted = new Set(want.saves);
  const at = Date.now();
  const hidden: string[] = [];
  const nextStories = stories.filter((s) => !s.id || wanted.has(`story|${s.id}|`));
  const nextQuotes = quotes.filter((q) => !q.storyId || wanted.has(`story|${q.storyId}|${q.blockId}`));
  const nextItems = items.filter((i) => !i.id || wanted.has(`${i.type}|${i.id}|`));
  for (const id of needStories) {
    const s = listing.get(id);
    if (s) nextStories.push({ id, slug: s.slug, title: s.title, collectionTitle: s.collection_title, at });
    else hidden.push(`story|${id}|`);
  }
  for (const [, id, blockId] of needQuotes) {
    const page = pages.get(id);
    const text = page?.blocks?.find((b) => b.id === blockId)?.text;
    if (page && text) nextQuotes.push({ storyId: id, storySlug: page.slug, storyTitle: page.title, blockId, text: plainText(text), at });
    else hidden.push(`story|${id}|${blockId}`);
  }
  const add = (type: SavedItem['type'], id: string, found: { slug: string } | undefined, text: string, detail: string | null) => {
    if (found) nextItems.push({ type, id, slug: found.slug, text, detail, at });
    else hidden.push(`${type}|${id}|`);
  };
  for (const id of need('proverb')) add('proverb', id, proverbs.get(id), proverbs.get(id)?.original_text ?? '', proverbs.get(id)?.translation ?? null);
  for (const id of need('phrase')) add('phrase', id, phrases.get(id), phrases.get(id)?.original_text ?? '', phrases.get(id)?.literal_translation ?? null);
  for (const id of need('fact')) add('fact', id, facts.get(id), facts.get(id)?.text ?? '', null);
  // Kinds the phone has no list for yet stay on the account untouched.
  for (const [type, id, block] of keys) if (!['story', 'short', 'proverb', 'phrase', 'fact'].includes(type)) hidden.push(`${type}|${id}|${block}`);

  const nextMarks: Record<string, ReadingMark> = Object.fromEntries(Object.entries(marks).filter(([, m]) => !m.id));
  for (const [id, m] of Object.entries(want.reading)) {
    const mine = markById.get(id);
    const story = listing.get(id);
    if (mine) nextMarks[mine.slug] = { ...mine.mark, position: m.position, done: m.done };
    else if (story) nextMarks[story.slug] = { id, title: story.title, collectionSlug: story.collection_slug, position: m.position, done: m.done, at };
  }

  const set = (name: string, value: unknown) => {
    if (JSON.stringify(getDeviceValue<unknown>(name, null)) !== JSON.stringify(value)) setDeviceValue(name, value);
  };
  set('saved:stories', nextStories);
  set('saved:quotes', nextQuotes);
  set('saved:items', nextItems);
  set('save:short', keys.filter(([t]) => t === 'short').map(([, id]) => id));
  set('like:short', want.likes.filter((k) => k.startsWith('short|')).map((k) => k.split('|')[1]!));
  set('reading', nextMarks);
  set('done:short', want.watched);
  set('days', want.days);
  set('favoriteLanguage', want.language);
  set('sync:hidden', hidden);
}

/** One round: read both sides, agree, write both sides. Throws when the account cannot be reached. */
export async function syncOnce(client: SupabaseClient, userId: string): Promise<void> {
  await deviceReady();
  const languages = await all<{ id: string; code: string }>(client.from('languages').select('id,code'));
  const remote = await readAccount(client, languages);
  const want = merge(getDeviceValue<Snapshot>('sync:base', EMPTY), readDevice(), remote);
  await writeAccount(client, userId, remote, want, languages);
  await writeDevice(client, want);
  setDeviceValue('sync:base', want);
}

/** Removes the account's data from this phone, at sign-out or after the account is deleted. */
export function clearAccountFromDevice(): void {
  for (const name of ACCOUNT_VALUES) {
    setDeviceValue(name, name === 'reading' ? {} : name === 'favoriteLanguage' ? null : name === 'sync:base' ? EMPTY : []);
  }
}
