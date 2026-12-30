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
  peopleSchema,
  pillarsSchema,
  shortSchema,
  storyHeaderSchema,
  type CollectionManifest,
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
  };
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

  if (problems.length > 0) throw new ContentError(problems);

  const report: IngestReport = {
    pillars: pillars?.length ?? 0,
    countries: countries?.length ?? 0,
    eras: eras?.length ?? 0,
    people: people?.length ?? 0,
    collections: [],
    stories: [],
    shorts: [],
    uploaded: [],
    alreadyStored: [],
  };

  if (pillars) await db.upsert('pillars', pillars, 'slug');
  if (countries) await db.upsert('countries', countries, 'code');
  if (eras) await db.upsert('eras', eras, 'slug');

  const pillarIds = new Map((await db.select('pillars')).map((r) => [String(r.slug), String(r.id)]));
  const countryIds = new Map((await db.select('countries')).map((r) => [String(r.code), String(r.id)]));
  const eraIds = new Map((await db.select('eras')).map((r) => [String(r.slug), String(r.id)]));

  const upload = async (key: string, path: string) => {
    const uploaded = await uploadOnce(store, key, path);
    (uploaded ? report.uploaded : report.alreadyStored).push(key);
    return key;
  };

  // is_published is never sent anywhere below: new items start unpublished and published ones stay as they are.
  if (people) {
    await db.upsert(
      'people',
      people.map((person) => ({
        slug: person.slug,
        name: person.name,
        born: person.born ?? null,
        died: person.died ?? null,
        is_living: person.is_living,
        country_id: person.country ? countryIds.get(person.country) : null,
        summary: person.summary ?? null,
        reviewed_by: person.review.reviewed_by,
        reviewed_at: person.review.reviewed_at,
      })),
      'slug',
    );
  }
  const personIds = new Map((await db.select('people')).map((r) => [String(r.slug), String(r.id)]));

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
        ],
        ['tag_type', 'tag_id'],
      );
      report.stories.push(story.slug);
    }
    report.collections.push(manifest.slug);
  }

  const storyIds = new Map((await db.select('stories')).map((r) => [String(r.slug), String(r.id)]));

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

  return report;
}
