import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { parseCaptions } from '@prime-sphere/engine/captions';
import type { z } from 'zod';
import type { ContentDb, Row } from './db.ts';
import { mediaKey, uploadOnce, type MediaStore } from './media.ts';
import { inspectMp4 } from './mp4.ts';
import {
  countriesSchema,
  erasSchema,
  explain,
  pillarsSchema,
  shortSchema,
  type ShortManifest,
  type SourceInput,
} from './schemas.ts';

export class ContentError extends Error {
  constructor(readonly problems: string[]) {
    super(problems.join('\n'));
  }
}

export type IngestReport = {
  pillars: number;
  countries: number;
  eras: number;
  shorts: string[];
  uploaded: string[];
  alreadyStored: string[];
};

type PreparedShort = {
  manifest: ShortManifest;
  dir: string;
  durationMs: number;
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

  const shortsDir = join(root, 'shorts');
  const shortDirs = (await exists(shortsDir))
    ? (await readdir(shortsDir, { withFileTypes: true })).filter((d) => d.isDirectory()).map((d) => d.name).sort()
    : [];
  const prepared: PreparedShort[] = [];
  for (const dirName of shortDirs) {
    const short = await prepareShort(root, dirName, problems);
    if (short) prepared.push(short);
  }

  // Everything a Short points at must exist, in this folder or already in the database.
  const known = {
    pillars: new Set([...(pillars ?? []).map((p) => p.slug), ...(await db.select('pillars')).map((r) => String(r.slug))]),
    countries: new Set([...(countries ?? []).map((c) => c.code), ...(await db.select('countries')).map((r) => String(r.code))]),
    eras: new Set([...(eras ?? []).map((e) => e.slug), ...(await db.select('eras')).map((r) => String(r.slug))]),
  };
  const storySlugs = [...new Set(prepared.flatMap((s) => (s.manifest.story ? [s.manifest.story] : [])))];
  const stories = storySlugs.length ? await db.select('stories', { slug: storySlugs }) : [];
  const storyIds = new Map(stories.map((r) => [String(r.slug), String(r.id)]));

  for (const { manifest } of prepared) {
    const label = `shorts/${manifest.slug}/short.json`;
    if (!known.pillars.has(manifest.pillar)) problems.push(`${label}: pillar "${manifest.pillar}" is not in pillars.json`);
    for (const code of manifest.tags.countries) {
      if (!known.countries.has(code)) problems.push(`${label}: country "${code}" is not in countries.json`);
    }
    for (const era of manifest.tags.eras) {
      if (!known.eras.has(era)) problems.push(`${label}: era "${era}" is not in eras.json`);
    }
    if (manifest.story && !storyIds.has(manifest.story)) {
      problems.push(`${label}: story "${manifest.story}" has not been ingested yet`);
    }
  }

  if (problems.length > 0) throw new ContentError(problems);

  const report: IngestReport = {
    pillars: pillars?.length ?? 0,
    countries: countries?.length ?? 0,
    eras: eras?.length ?? 0,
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

  for (const { manifest, dir, durationMs } of prepared) {
    const folder = `shorts/${manifest.slug}`;
    // Posters and captions are open; the video itself sits under paid/ so Phase 6 can lock it.
    const files = [
      { column: 'video_key', path: join(dir, manifest.video), key: await mediaKey('paid', folder, 'video', join(dir, manifest.video)) },
      { column: 'poster_key', path: join(dir, manifest.poster), key: await mediaKey('public', folder, 'poster', join(dir, manifest.poster)) },
      { column: 'captions_key', path: join(dir, manifest.captions), key: await mediaKey('public', folder, 'captions', join(dir, manifest.captions)) },
    ];
    const keys: Row = {};
    for (const file of files) {
      const uploaded = await uploadOnce(store, file.key, file.path);
      (uploaded ? report.uploaded : report.alreadyStored).push(file.key);
      keys[file.column] = file.key;
    }

    const sourceRows = await db.upsert(
      'sources',
      manifest.sources.map((s) => ({
        key: sourceKey(s),
        title: s.title,
        author: s.author ?? null,
        publisher: s.publisher ?? null,
        year: s.year ?? null,
        url: s.url ?? null,
      })),
      'key',
    );
    const sourceIds = new Map(sourceRows.map((r) => [String(r.key), String(r.id)]));

    // is_published is never sent: new Shorts start unpublished and published ones stay as they are.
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
