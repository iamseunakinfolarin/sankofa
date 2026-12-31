import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { imageSize } from 'image-size';
import { parseCaptions } from '@prime-sphere/engine/captions';
import type { z } from 'zod';
import type { ContentDb, Row } from './db.ts';
import { mediaKey, uploadOnce, type MediaStore } from './media.ts';
import { inspectMp4 } from './mp4.ts';
import {
  collectionSchema,
  countriesSchema,
  erasSchema,
  explain,
  factsSchema,
  languagesSchema,
  peopleSchema,
  phraseSchema,
  proverbSchema,
  scheduleSchema,
  pillarsSchema,
  shortSchema,
  storyHeaderSchema,
  type CollectionManifest,
  type PhraseManifest,
  type ProverbManifest,
  type ShortManifest,
  type SourceInput,
  type StoryHeader,
} from './schemas.ts';
import { assignBlockIds, parseStoryFile, readingMinutes, type DraftBlock, type StoredBlock } from './story.ts';

export class ContentError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
  }
}

export type IngestReport = {
  pillars: number;
  countries: number;
  eras: number;
  people: number;
  languages: number;
  proverbs: string[];
  phrases: string[];
  facts: string[];
  /** Dates that now have a schedule row. */
  scheduledDays: string[];
  collections: string[];
  stories: string[];
  shorts: string[];
  uploaded: string[];
  alreadyStored: string[];
};

type PreparedShort = {
  manifest: ShortManifest;
  dir: string;
  durationMs: number;
};

type PreparedStory = {
  slug: string;
  header: StoryHeader;
  blocks: DraftBlock[];
  /** Position in the collection's reading order. */
  position: number;
};

type PreparedCollection = {
  manifest: CollectionManifest;
  dir: string;
  stories: PreparedStory[];
};

async function exists(path: string): Promise<boolean> {
  return stat(path).then(
    () => true,
    () => false,
  );
}

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch (error) {
    throw new ContentError([`${path}: not valid JSON (${(error as Error).message})`]);
  }
}

async function readOptional<S extends z.ZodType>(
  root: string,
  name: string,
  schema: S,
  problems: string[],
): Promise<z.infer<S> | null> {
  const path = join(root, name);
  if (!(await exists(path))) return null;
  const result = schema.safeParse(await readJson(path));
  if (!result.success) {
    problems.push(explain(name, result.error));
    return null;
  }
  return result.data;
}

/** A fingerprint of a citation, so the same source is stored once however many items cite it. */
export function sourceKey(source: SourceInput): string {
  const parts = [source.title, source.author ?? '', source.publisher ?? '', source.year ?? '', source.url ?? ''];
  const normal = parts.map((p) => String(p).trim().toLowerCase().replace(/\s+/g, ' ')).join('|');
  return createHash('sha256').update(normal).digest('hex').slice(0, 20);
}

async function prepareShort(root: string, dirName: string, problems: string[]): Promise<PreparedShort | null> {
  const dir = join(root, 'shorts', dirName);
  const label = `shorts/${dirName}`;
  const manifestPath = join(dir, 'short.json');
  if (!(await exists(manifestPath))) {
    problems.push(`${label}: short.json is missing`);
    return null;
  }
  const parsed = shortSchema.safeParse(await readJson(manifestPath));
  if (!parsed.success) {
    problems.push(explain(`${label}/short.json`, parsed.error));
    return null;
  }
  const manifest = parsed.data;
  const before = problems.length;
  if (manifest.slug !== dirName) {
    problems.push(`${label}/short.json: slug "${manifest.slug}" must match the folder name "${dirName}"`);
  }

  for (const file of [manifest.video, manifest.poster, manifest.captions]) {
    if (!(await exists(join(dir, file)))) problems.push(`${label}: file "${file}" is missing`);
  }
  if (problems.length > before) return null;

  if (!/\.mp4$/i.test(manifest.video)) problems.push(`${label}: the video must be an .mp4 file`);
  if (!/\.(jpe?g|png|webp)$/i.test(manifest.poster)) problems.push(`${label}: the poster must be a .jpg, .png or .webp image`);
  if (problems.length > before) return null;

  let durationMs = 0;
  try {
    const info = await inspectMp4(join(dir, manifest.video));
    durationMs = info.durationMs;
    if (!info.fastStart) {
      problems.push(
        `${label}/${manifest.video}: the video is not "fast start", so it cannot begin playing until it has fully downloaded. ` +
          `Re-export it with fast start (ffmpeg: -movflags +faststart).`,
      );
    }
  } catch (error) {
    problems.push(`${label}/${manifest.video}: ${(error as Error).message}`);
  }

  try {
    const captions = parseCaptions(await readJson(join(dir, manifest.captions)));
    const lastEnd = captions.cues.at(-1)!.end_ms;
    if (durationMs > 0 && lastEnd > durationMs + 500) {
      problems.push(`${label}/${manifest.captions}: the last caption ends at ${lastEnd} ms but the video is ${durationMs} ms long`);
    }
  } catch (error) {
    problems.push(`${label}/${manifest.captions}: ${(error as Error).message}`);
  }

  return problems.length > before ? null : { manifest, dir, durationMs };
}

async function prepareCollection(root: string, dirName: string, problems: string[]): Promise<PreparedCollection | null> {
  const dir = join(root, 'collections', dirName);
  const label = `collections/${dirName}`;
  const manifestPath = join(dir, 'collection.json');
  if (!(await exists(manifestPath))) {
    problems.push(`${label}: collection.json is missing`);
    return null;
  }
  const parsed = collectionSchema.safeParse(await readJson(manifestPath));
  if (!parsed.success) {
    problems.push(explain(`${label}/collection.json`, parsed.error));
    return null;
  }
  const manifest = parsed.data;
  const before = problems.length;
  if (manifest.slug !== dirName) {
    problems.push(`${label}/collection.json: slug "${manifest.slug}" must match the folder name "${dirName}"`);
  }
  if (manifest.cover && !(await exists(join(dir, manifest.cover.file)))) {
    problems.push(`${label}: cover file "${manifest.cover.file}" is missing`);
  }
  if (new Set(manifest.stories).size !== manifest.stories.length) {
    problems.push(`${label}/collection.json: a story is listed twice`);
  }

  const files = (await readdir(dir)).filter((name) => name.endsWith('.md')).map((name) => basename(name, '.md'));
  for (const slug of files) {
    if (!manifest.stories.includes(slug)) {
      problems.push(`${label}/${slug}.md: this story is not in the "stories" list of collection.json, so it has no place in the reading order`);
    }
  }

  const stories: PreparedStory[] = [];
  for (const [position, slug] of manifest.stories.entries()) {
    const file = `${label}/${slug}.md`;
    if (!files.includes(slug)) {
      problems.push(`${file}: listed in collection.json but the file is missing`);
      continue;
    }
    const story = parseStoryFile(await readFile(join(dir, `${slug}.md`), 'utf8'));
    for (const problem of story.problems) problems.push(`${file}: ${problem}`);
    if (story.header === null) continue;
    const header = storyHeaderSchema.safeParse(story.header);
    if (!header.success) {
      problems.push(explain(file, header.error));
      continue;
    }
    const listed = new Set(header.data.images.map((image) => image.file));
    for (const image of header.data.images) {
      if (!(await exists(join(dir, image.file)))) problems.push(`${file}: image file "${image.file}" is missing`);
    }
    const used = new Set<string>();
    for (const block of story.blocks) {
      if (block.type !== 'image') continue;
      used.add(block.file);
      if (!listed.has(block.file)) {
        problems.push(`${file}: image "${block.file}" is used in the story but not described under "images" in the header`);
      }
    }
    for (const name of listed) {
      if (!used.has(name)) problems.push(`${file}: image "${name}" is in the header but never used in the story`);
    }
    stories.push({ slug, header: header.data, blocks: story.blocks, position });
  }
  return problems.length > before ? null : { manifest, dir, stories };
}

/** The longest a phrase or proverb recording may be. */
const MAX_AUDIO_MS = 15_000;

/** Checks a recording and returns its length, or 0 after reporting a problem. */
async function inspectAudio(path: string, label: string, problems: string[]): Promise<number> {
  try {
    const { durationMs } = await inspectMp4(path);
    if (durationMs > MAX_AUDIO_MS) {
      problems.push(`${label}: the recording is ${(durationMs / 1000).toFixed(1)} seconds long; keep it under ${MAX_AUDIO_MS / 1000}`);
    }
    return durationMs;
  } catch {
    problems.push(`${label}: not a valid .m4a (AAC) recording`);
    return 0;
  }
}

/** Reads every <slug>.json in a folder against a schema. The slug must match the file name. */
async function readFolder<S extends z.ZodType<{ slug: string }>>(
  root: string,
  folder: string,
  schema: S,
  problems: string[],
): Promise<z.infer<S>[]> {
  const dir = join(root, folder);
  if (!(await exists(dir))) return [];
  const out: z.infer<S>[] = [];
  for (const name of (await readdir(dir)).filter((n) => n.endsWith('.json')).sort()) {
    const label = `${folder}/${name}`;
    const result = schema.safeParse(await readJson(join(dir, name)));
    if (!result.success) {
      problems.push(explain(label, result.error));
      continue;
    }
    if (result.data.slug !== basename(name, '.json')) {
      problems.push(`${label}: slug "${result.data.slug}" must match the file name`);
      continue;
    }
    out.push(result.data);
  }
  return out;
}

function sourceRowsFor(sources: SourceInput[]): Row[] {
  return sources.map((s) => ({
    key: sourceKey(s),
    title: s.title,
    author: s.author ?? null,
    publisher: s.publisher ?? null,
    year: s.year ?? null,
    url: s.url ?? null,
  }));
}

/** Makes the rows in a link table match `wanted` for one item, adding before removing. */
async function syncLinks(
  db: ContentDb,
  table: 'content_sources' | 'content_tags',
  itemType: string,
  itemId: string,
  wanted: Row[],
  keyColumns: string[],
): Promise<void> {
  const keyOf = (row: Row) => keyColumns.map((c) => String(row[c])).join('|');
  await db.insertMissing(table, wanted, ['item_type', 'item_id', ...keyColumns].join(','));
  const wantedKeys = new Set(wanted.map(keyOf));
  const current = await db.select(table, { item_type: itemType, item_id: itemId });
  for (const row of current) {
    if (wantedKeys.has(keyOf(row))) continue;
    const filter: Record<string, string> = { item_type: itemType, item_id: itemId };
    for (const column of keyColumns) filter[column] = String(row[column]);
    await db.remove(table, filter);
  }
}

/**
 * Validates a content folder, uploads its media and upserts its rows.
 * Nothing is uploaded or written unless the whole folder is valid.
 * Safe to run twice. New content is left unpublished.
 */
export async function ingest(root: string, db: ContentDb, store: MediaStore): Promise<IngestReport> {
  if (!(await exists(root))) throw new ContentError([`${root}: folder not found`]);
  const problems: string[] = [];

  const pillars = await readOptional(root, 'pillars.json', pillarsSchema, problems);
  const countries = await readOptional(root, 'countries.json', countriesSchema, problems);
  const eras = await readOptional(root, 'eras.json', erasSchema, problems);
  const people = await readOptional(root, 'people.json', peopleSchema, problems);
  const languages = await readOptional(root, 'languages.json', languagesSchema, problems);
  const facts = await readOptional(root, 'facts.json', factsSchema, problems);
  const proverbs: ProverbManifest[] = await readFolder(root, 'proverbs', proverbSchema, problems);
  const phrases: PhraseManifest[] = await readFolder(root, 'phrases', phraseSchema, problems);

  const audioMs = new Map<string, number>();
  for (const item of [...proverbs.map((p) => ({ ...p, folder: 'proverbs' })), ...phrases.map((p) => ({ ...p, folder: 'phrases' }))]) {
    if (!item.audio) continue;
    const label = `${item.folder}/${item.slug}.json`;
    const path = join(root, item.folder, item.audio);
    if (!(await exists(path))) problems.push(`${label}: audio file "${item.audio}" is missing`);
    else audioMs.set(`${item.folder}/${item.slug}`, await inspectAudio(path, `${item.folder}/${item.audio}`, problems));
  }
  for (const person of people ?? []) {
    if (person.portrait && !(await exists(join(root, 'people', person.portrait.file)))) {
      problems.push(`people.json: ${person.slug}: portrait file "people/${person.portrait.file}" is missing`);
    }
  }

  const collectionsDir = join(root, 'collections');
  const collectionDirs = (await exists(collectionsDir))
    ? (await readdir(collectionsDir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    : [];
  const collections: PreparedCollection[] = [];
  for (const dirName of collectionDirs) {
    const collection = await prepareCollection(root, dirName, problems);
    if (collection) collections.push(collection);
  }

  const shortsDir = join(root, 'shorts');
  const shortDirs = (await exists(shortsDir))
    ? (await readdir(shortsDir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    : [];
  const prepared: PreparedShort[] = [];
  for (const dirName of shortDirs) {
    const short = await prepareShort(root, dirName, problems);
    if (short) prepared.push(short);
  }

  // Everything an item points at must exist, in this folder or already in the database.
  const known = {
    pillars: new Set([...(pillars ?? []).map((p) => p.slug), ...(await db.select('pillars')).map((r) => String(r.slug))]),
    countries: new Set([...(countries ?? []).map((c) => c.code), ...(await db.select('countries')).map((r) => String(r.code))]),
    eras: new Set([...(eras ?? []).map((e) => e.slug), ...(await db.select('eras')).map((r) => String(r.slug))]),
    languages: new Set([...(languages ?? []).map((l) => l.code), ...(await db.select('languages')).map((r) => String(r.code))]),
    proverbs: new Set([...proverbs.map((p) => p.slug), ...(await db.select('proverbs')).map((r) => String(r.slug))]),
  };
  for (const item of [...proverbs.map((p) => ({ ...p, folder: 'proverbs' })), ...phrases.map((p) => ({ ...p, folder: 'phrases' }))]) {
    if (!known.languages.has(item.language)) {
      problems.push(`${item.folder}/${item.slug}.json: language "${item.language}" is not in languages.json`);
    }
  }
  for (const list of [proverbs, phrases, facts ?? []]) {
    const seen = new Set<string>();
    for (const item of list) {
      if (seen.has(item.slug)) problems.push(`the slug "${item.slug}" is used twice`);
      seen.add(item.slug);
    }
  }
  const peopleRows = await db.select('people');
  const living = new Map<string, boolean>(peopleRows.map((r) => [String(r.slug), Boolean(r.is_living)]));
  for (const person of people ?? []) {
    living.set(person.slug, person.is_living);
    if (person.country && !known.countries.has(person.country)) {
      problems.push(`people.json: ${person.slug}: country "${person.country}" is not in countries.json`);
    }
  }

  const existingStories = await db.select('stories');
  const existingCollections = new Map((await db.select('collections')).map((r) => [String(r.id), String(r.slug)]));
  const storyOwner = new Map<string, string>();
  for (const collection of collections) {
    const label = `collections/${collection.manifest.slug}`;
    if (!known.pillars.has(collection.manifest.pillar)) {
      problems.push(`${label}/collection.json: pillar "${collection.manifest.pillar}" is not in pillars.json`);
    }
    for (const story of collection.stories) {
      const file = `${label}/${story.slug}.md`;
      const other = storyOwner.get(story.slug);
      if (other) problems.push(`${file}: the slug "${story.slug}" is already used in collections/${other}`);
      storyOwner.set(story.slug, collection.manifest.slug);
      const stored = existingStories.find((r) => String(r.slug) === story.slug);
      const storedIn = stored?.collection_id ? existingCollections.get(String(stored.collection_id)) : undefined;
      if (storedIn && storedIn !== collection.manifest.slug) {
        problems.push(`${file}: the slug "${story.slug}" already belongs to a story in the collection "${storedIn}"`);
      }
      if (story.header.pillar && !known.pillars.has(story.header.pillar)) {
        problems.push(`${file}: pillar "${story.header.pillar}" is not in pillars.json`);
      }
      for (const code of story.header.tags.countries) {
        if (!known.countries.has(code)) problems.push(`${file}: country "${code}" is not in countries.json`);
      }
      for (const era of story.header.tags.eras) {
        if (!known.eras.has(era)) problems.push(`${file}: era "${era}" is not in eras.json`);
      }
      for (const proverb of story.header.tags.proverbs) {
        if (!known.proverbs.has(proverb)) problems.push(`${file}: proverb "${proverb}" does not exist in this folder or in the database`);
      }
      for (const person of story.header.tags.people) {
        if (!living.has(person)) {
          problems.push(`${file}: person "${person}" is not in people.json`);
        } else if (living.get(person) && !story.header.needs_legal_review) {
          problems.push(
            `${file}: "${person}" is a living person, so this story needs a legal read. Set "needs_legal_review: true" in the header.`,
          );
        }
      }
    }
  }

  const storySlugs = new Set([...existingStories.map((r) => String(r.slug)), ...storyOwner.keys()]);

  for (const fact of facts ?? []) {
    if (!known.pillars.has(fact.pillar)) problems.push(`facts.json: ${fact.slug}: pillar "${fact.pillar}" is not in pillars.json`);
    if (fact.story && !storySlugs.has(fact.story)) {
      problems.push(`facts.json: ${fact.slug}: story "${fact.story}" does not exist in this folder or in the database`);
    }
  }

  for (const { manifest } of prepared) {
    const label = `shorts/${manifest.slug}/short.json`;
    if (!known.pillars.has(manifest.pillar)) problems.push(`${label}: pillar "${manifest.pillar}" is not in pillars.json`);
    for (const code of manifest.tags.countries) {
      if (!known.countries.has(code)) problems.push(`${label}: country "${code}" is not in countries.json`);
    }
    for (const era of manifest.tags.eras) {
      if (!known.eras.has(era)) problems.push(`${label}: era "${era}" is not in eras.json`);
    }
    if (manifest.story && !storySlugs.has(manifest.story)) {
      problems.push(`${label}: story "${manifest.story}" does not exist in this folder or in the database`);
    }
  }

  // The daily schedule: every pick must exist, here or in the database.
  const SLOTS = [
    { field: 'story', table: 'stories', known: storySlugs },
    { field: 'short', table: 'shorts', known: new Set([...prepared.map((p) => p.manifest.slug), ...(await db.select('shorts')).map((r) => String(r.slug))]) },
    { field: 'proverb', table: 'proverbs', known: known.proverbs },
    { field: 'phrase', table: 'phrases', known: new Set([...phrases.map((p) => p.slug), ...(await db.select('phrases')).map((r) => String(r.slug))]) },
    { field: 'person', table: 'people', known: new Set(living.keys()) },
    { field: 'fact', table: 'facts', known: new Set([...(facts ?? []).map((f) => f.slug), ...(await db.select('facts')).map((r) => String(r.slug))]) },
  ] as const;
  const days: z.infer<typeof scheduleSchema> = [];
  const scheduleDir = join(root, 'schedule');
  for (const name of (await exists(scheduleDir)) ? (await readdir(scheduleDir)).filter((n) => n.endsWith('.json')).sort() : []) {
    const label = `schedule/${name}`;
    const month = basename(name, '.json');
    if (!/^\d{4}-\d{2}$/.test(month)) {
      problems.push(`${label}: name the file after its month, for example 2027-01.json`);
      continue;
    }
    const parsed = scheduleSchema.safeParse(await readJson(join(scheduleDir, name)));
    if (!parsed.success) {
      problems.push(explain(label, parsed.error));
      continue;
    }
    for (const day of parsed.data) {
      if (!day.date.startsWith(month) || Number.isNaN(Date.parse(day.date))) problems.push(`${label}: ${day.date} is not a day in ${month}`);
      if (days.some((d) => d.date === day.date)) problems.push(`${label}: ${day.date} appears twice`);
      for (const slot of SLOTS) {
        const wanted = day[slot.field];
        if (wanted && !slot.known.has(wanted)) problems.push(`${label}: ${day.date}: ${slot.field} "${wanted}" does not exist in this folder or in the database`);
      }
      days.push(day);
    }
  }

  if (problems.length > 0) throw new ContentError(problems);

  const report: IngestReport = {
    pillars: pillars?.length ?? 0,
    countries: countries?.length ?? 0,
    eras: eras?.length ?? 0,
    people: people?.length ?? 0,
    languages: languages?.length ?? 0,
    proverbs: [],
    phrases: [],
    facts: [],
    scheduledDays: [],
    collections: [],
    stories: [],
    shorts: [],
    uploaded: [],
    alreadyStored: [],
  };

  if (pillars) await db.upsert('pillars', pillars, 'slug');
  if (countries) await db.upsert('countries', countries, 'code');
  if (eras) await db.upsert('eras', eras, 'slug');
  if (languages) await db.upsert('languages', languages, 'code');

  const pillarIds = new Map((await db.select('pillars')).map((r) => [String(r.slug), String(r.id)]));
  const countryIds = new Map((await db.select('countries')).map((r) => [String(r.code), String(r.id)]));
  const eraIds = new Map((await db.select('eras')).map((r) => [String(r.slug), String(r.id)]));
  const languageIds = new Map((await db.select('languages')).map((r) => [String(r.code), String(r.id)]));

  /** Stores an item's citations and makes its links match. */
  const syncSources = async (itemType: string, itemId: string, sources: SourceInput[]) => {
    const rows = await db.upsert('sources', sourceRowsFor(sources), 'key');
    const ids = new Map(rows.map((r) => [String(r.key), String(r.id)]));
    await syncLinks(
      db,
      'content_sources',
      itemType,
      itemId,
      sources.map((s, i) => ({ item_type: itemType, item_id: itemId, source_id: ids.get(sourceKey(s)), sort_order: i })),
      ['source_id'],
    );
  };

  const upload = async (key: string, path: string) => {
    const uploaded = await uploadOnce(store, key, path);
    (uploaded ? report.uploaded : report.alreadyStored).push(key);
    return key;
  };

  // is_published is never sent anywhere below: new items start unpublished and published ones stay as they are.
  for (const person of people ?? []) {
    const portraitPath = person.portrait ? join(root, 'people', person.portrait.file) : null;
    const [row] = await db.upsert(
      'people',
      [
        {
          slug: person.slug,
          name: person.name,
          born: person.born ?? null,
          died: person.died ?? null,
          is_living: person.is_living,
          country_id: person.country ? countryIds.get(person.country) : null,
          summary: person.summary ?? null,
          profile: person.profile ?? null,
          is_featured: person.featured,
          portrait_key: portraitPath ? await upload(await mediaKey('public', `people/${person.slug}`, 'portrait', portraitPath), portraitPath) : null,
          portrait_credit: person.portrait?.credit ?? null,
          needs_legal_review: person.needs_legal_review,
          legal_reviewed_at: person.legal_reviewed_at ?? null,
          reviewed_by: person.review.reviewed_by,
          reviewed_at: person.review.reviewed_at,
        },
      ],
      'slug',
    );
    await syncSources('person', String(row!.id), person.sources);
  }
  const personIds = new Map((await db.select('people')).map((r) => [String(r.slug), String(r.id)]));

  for (const proverb of proverbs) {
    const audioPath = proverb.audio ? join(root, 'proverbs', proverb.audio) : null;
    const [row] = await db.upsert(
      'proverbs',
      [
        {
          slug: proverb.slug,
          language_id: languageIds.get(proverb.language),
          original_text: proverb.original_text,
          translation: proverb.translation,
          meaning: proverb.meaning ?? null,
          story_text: proverb.story ?? null,
          people_group: proverb.people_group,
          audio_key: audioPath ? await upload(await mediaKey('paid', `proverbs/${proverb.slug}`, 'audio', audioPath), audioPath) : null,
          reviewed_by: proverb.review.reviewed_by,
          reviewed_at: proverb.review.reviewed_at,
        },
      ],
      'slug',
    );
    await syncSources('proverb', String(row!.id), proverb.sources);
    report.proverbs.push(proverb.slug);
  }
  const proverbIds = new Map((await db.select('proverbs')).map((r) => [String(r.slug), String(r.id)]));

  for (const phrase of phrases) {
    const audioPath = join(root, 'phrases', phrase.audio);
    await db.upsert(
      'phrases',
      [
        {
          slug: phrase.slug,
          language_id: languageIds.get(phrase.language),
          original_text: phrase.original_text,
          literal_translation: phrase.literal_translation,
          usage_note: phrase.usage_note ?? null,
          // Under paid/ so Phase 6 can keep the archive for subscribers.
          audio_key: await upload(await mediaKey('paid', `phrases/${phrase.slug}`, 'audio', audioPath), audioPath),
          audio_ms: audioMs.get(`phrases/${phrase.slug}`) ?? null,
          speaker_credit: phrase.speaker_credit,
          reviewed_by: phrase.review.reviewed_by,
          reviewed_at: phrase.review.reviewed_at,
        },
      ],
      'slug',
    );
    report.phrases.push(phrase.slug);
  }

  for (const { manifest, dir, stories } of collections) {
    const cover = manifest.cover
      ? await upload(await mediaKey('public', `collections/${manifest.slug}`, 'cover', join(dir, manifest.cover.file)), join(dir, manifest.cover.file))
      : null;
    const [collectionRow] = await db.upsert(
      'collections',
      [
        {
          slug: manifest.slug,
          title: manifest.title,
          description: manifest.description ?? null,
          pillar_id: pillarIds.get(manifest.pillar),
          cover_key: cover,
          cover_credit: manifest.cover?.credit ?? null,
          sort_order: manifest.sort_order,
          reviewed_by: manifest.review.reviewed_by,
          reviewed_at: manifest.review.reviewed_at,
        },
      ],
      'slug',
    );
    const collectionId = String(collectionRow!.id);

    for (const story of stories) {
      const { header } = story;
      const folder = `stories/${story.slug}`;
      const images = new Map(header.images.map((image) => [image.file, image]));
      const drafts: Omit<StoredBlock, 'id'>[] = [];
      for (const block of story.blocks) {
        if (block.type !== 'image') {
          drafts.push(block);
          continue;
        }
        const image = images.get(block.file)!;
        const path = join(dir, block.file);
        const size = imageSize(await readFile(path));
        drafts.push({
          type: 'image',
          image_key: await upload(await mediaKey('public', folder, basename(block.file, extname(block.file)), path), path),
          width: size.width,
          height: size.height,
          alt: image.alt,
          caption: image.caption ?? null,
          credit: image.credit ?? null,
          is_illustration: image.kind === 'illustration',
        });
      }

      const [storyRow] = await db.upsert(
        'stories',
        [
          {
            slug: story.slug,
            collection_id: collectionId,
            pillar_id: pillarIds.get(header.pillar ?? manifest.pillar),
            title: header.title,
            summary: header.summary ?? null,
            reading_minutes: readingMinutes(story.blocks),
            sort_order: story.position,
            // The first story of every collection is free unless the header says otherwise.
            is_free: header.is_free ?? story.position === 0,
            reviewed_by: header.review.reviewed_by,
            reviewed_at: header.review.reviewed_at,
            needs_legal_review: header.needs_legal_review,
            legal_reviewed_at: header.legal_reviewed_at ?? null,
          },
        ],
        'slug',
      );
      const storyId = String(storyRow!.id);

      const [stored] = await db.select('story_bodies', { story_id: storyId });
      const body = assignBlockIds(drafts, (stored?.blocks as StoredBlock[] | undefined) ?? [], Number(stored?.next_block_number ?? 1));
      await db.upsert('story_bodies', [{ story_id: storyId, blocks: body.blocks, next_block_number: body.nextNumber }], 'story_id');

      const sourceRows = await db.upsert('sources', sourceRowsFor(header.sources), 'key');
      const sourceIds = new Map(sourceRows.map((r) => [String(r.key), String(r.id)]));
      await syncLinks(
        db,
        'content_sources',
        'story',
        storyId,
        header.sources.map((s, i) => ({ item_type: 'story', item_id: storyId, source_id: sourceIds.get(sourceKey(s)), sort_order: i })),
        ['source_id'],
      );
      await syncLinks(
        db,
        'content_tags',
        'story',
        storyId,
        [
          ...header.tags.countries.map((code) => ({ item_type: 'story', item_id: storyId, tag_type: 'country', tag_id: countryIds.get(code) })),
          ...header.tags.eras.map((era) => ({ item_type: 'story', item_id: storyId, tag_type: 'era', tag_id: eraIds.get(era) })),
          ...header.tags.people.map((person) => ({ item_type: 'story', item_id: storyId, tag_type: 'person', tag_id: personIds.get(person) })),
          ...header.tags.proverbs.map((proverb) => ({ item_type: 'story', item_id: storyId, tag_type: 'proverb', tag_id: proverbIds.get(proverb) })),
        ],
        ['tag_type', 'tag_id'],
      );
      report.stories.push(story.slug);
    }
    report.collections.push(manifest.slug);
  }

  const storyIds = new Map((await db.select('stories')).map((r) => [String(r.slug), String(r.id)]));

  for (const fact of facts ?? []) {
    const [row] = await db.upsert(
      'facts',
      [
        {
          slug: fact.slug,
          pillar_id: pillarIds.get(fact.pillar),
          text: fact.text,
          story_id: fact.story ? storyIds.get(fact.story) : null,
          reviewed_by: fact.review.reviewed_by,
          reviewed_at: fact.review.reviewed_at,
        },
      ],
      'slug',
    );
    await syncSources('fact', String(row!.id), fact.sources);
    report.facts.push(fact.slug);
  }

  for (const { manifest, dir, durationMs } of prepared) {
    const folder = `shorts/${manifest.slug}`;
    // Posters and captions are open; the video itself sits under paid/ so Phase 6 can lock it.
    const files = [
      { column: 'video_key', path: join(dir, manifest.video), key: await mediaKey('paid', folder, 'video', join(dir, manifest.video)) },
      { column: 'poster_key', path: join(dir, manifest.poster), key: await mediaKey('public', folder, 'poster', join(dir, manifest.poster)) },
      { column: 'captions_key', path: join(dir, manifest.captions), key: await mediaKey('public', folder, 'captions', join(dir, manifest.captions)) },
    ];
    const keys: Row = {};
    for (const file of files) keys[file.column] = await upload(file.key, file.path);

    const sourceRows = await db.upsert('sources', sourceRowsFor(manifest.sources), 'key');
    const sourceIds = new Map(sourceRows.map((r) => [String(r.key), String(r.id)]));

    const [row] = await db.upsert(
      'shorts',
      [
        {
          slug: manifest.slug,
          title: manifest.title,
          description: manifest.description ?? null,
          pillar_id: pillarIds.get(manifest.pillar),
          story_id: manifest.story ? storyIds.get(manifest.story) : null,
          is_dramatized: manifest.is_dramatized,
          duration_ms: durationMs,
          sort_order: manifest.sort_order,
          reviewed_by: manifest.review.reviewed_by,
          reviewed_at: manifest.review.reviewed_at,
          ...keys,
        },
      ],
      'slug',
    );
    const shortId = String(row!.id);

    await syncLinks(
      db,
      'content_sources',
      'short',
      shortId,
      manifest.sources.map((s, i) => ({ item_type: 'short', item_id: shortId, source_id: sourceIds.get(sourceKey(s)), sort_order: i })),
      ['source_id'],
    );
    await syncLinks(
      db,
      'content_tags',
      'short',
      shortId,
      [
        ...manifest.tags.countries.map((code) => ({ item_type: 'short', item_id: shortId, tag_type: 'country', tag_id: countryIds.get(code) })),
        ...manifest.tags.eras.map((era) => ({ item_type: 'short', item_id: shortId, tag_type: 'era', tag_id: eraIds.get(era) })),
      ],
      ['tag_type', 'tag_id'],
    );
    report.shorts.push(manifest.slug);
  }

  if (days.length > 0) {
    const ids = new Map<string, Map<string, string>>();
    for (const slot of SLOTS) ids.set(slot.field, new Map((await db.select(slot.table)).map((r) => [String(r.slug), String(r.id)])));
    await db.upsert(
      'daily_schedule',
      days.map((day) => {
        const row: Row = { date: day.date };
        for (const slot of SLOTS) row[`${slot.field}_id`] = day[slot.field] ? ids.get(slot.field)!.get(day[slot.field]!) : null;
        return row;
      }),
      'date',
    );
    report.scheduledDays = days.map((day) => day.date);
  }

  return report;
}
