import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { check } from '../src/check.ts';
import { ContentError, ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { makeFixtureContent } from './fixtures.ts';
import { createTestDatabase } from './pgdb.ts';

// These tests need a Postgres server to create a throwaway database on, for example:
//   TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres pnpm test
const adminUrl = process.env.TEST_DATABASE_URL;

async function listFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries.filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name).slice(dir.length + 1)).sort();
}

async function editShort(content: string, slug: string, edit: (m: Record<string, unknown>) => void): Promise<void> {
  const path = join(content, 'shorts', slug, 'short.json');
  const manifest = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>;
  edit(manifest);
  await writeFile(path, JSON.stringify(manifest));
}

describe('content pipeline', { skip: adminUrl ? false : 'TEST_DATABASE_URL is not set' }, () => {
  let t: Awaited<ReturnType<typeof createTestDatabase>>;
  let work: string;
  let content: string;
  let media: string;
  let store: FolderStore;

  before(async () => {
    t = await createTestDatabase(adminUrl!);
    work = await mkdtemp(join(tmpdir(), 'ps-content-'));
    content = join(work, 'content');
    media = join(work, 'media');
    store = new FolderStore(media);
    await makeFixtureContent(content);
  });

  after(async () => {
    await t?.drop();
    if (work) await rm(work, { recursive: true, force: true });
  });

  /** Runs a query as an app user with only the publishable key. */
  async function asAnon<T>(sql: string): Promise<T[]> {
    const client = await t.pool.connect();
    try {
      await client.query('begin; set local role anon');
      const result = await client.query(sql);
      return result.rows as T[];
    } finally {
      await client.query('rollback');
      client.release();
    }
  }

  test('one ingest call loads three Shorts, unpublished, with media and sources', async () => {
    const report = await ingest(content, t.db, store);
    assert.deepEqual(report.shorts, ['test-short-1', 'test-short-2', 'test-short-3']);
    assert.equal(report.uploaded.length, 9);

    const shorts = await t.db.select('shorts');
    assert.equal(shorts.length, 3);
    for (const short of shorts) {
      assert.equal(short.is_published, false);
      assert.match(String(short.video_key), /^paid\/shorts\/test-short-\d\/video\.[0-9a-f]{12}\.mp4$/);
      assert.match(String(short.poster_key), /^public\/shorts\/test-short-\d\/poster\.[0-9a-f]{12}\.jpg$/);
      assert.match(String(short.captions_key), /^public\/shorts\/test-short-\d\/captions\.[0-9a-f]{12}\.json$/);
      assert.ok(Number(short.duration_ms) > 2500 && Number(short.duration_ms) < 3500);
    }
    assert.equal((await listFiles(media)).length, 9);
    assert.equal((await t.db.select('content_sources')).length, 3);
    assert.equal((await t.db.select('content_tags')).length, 5);
    assert.equal((await asAnon('select * from shorts_feed')).length, 0, 'unpublished Shorts are not in the feed');
  });

  test('running ingest twice changes nothing', async () => {
    const report = await ingest(content, t.db, store);
    assert.equal(report.uploaded.length, 0);
    assert.equal(report.alreadyStored.length, 9);
    assert.equal((await t.db.select('shorts')).length, 3);
    assert.equal((await t.db.select('sources')).length, 3);
    assert.equal((await t.db.select('content_sources')).length, 3);
    assert.equal((await t.db.select('pillars')).length, 2);
  });

  test('publishing puts a Short in the feed that anyone can read, with its sources', async () => {
    await setPublished(t.db, 'test-short-2', true);
    const feed = await asAnon<{ slug: string; pillar_name: string; sources: { title: string }[]; is_dramatized: boolean }>(
      'select * from shorts_feed',
    );
    assert.equal(feed.length, 1);
    assert.equal(feed[0]!.slug, 'test-short-2');
    assert.equal(feed[0]!.pillar_name, 'African history');
    assert.equal(feed[0]!.is_dramatized, true);
    assert.equal(feed[0]!.sources[0]!.title, 'Test source 2 (not a real citation)');
    assert.equal((await asAnon('select * from shorts')).length, 1, 'only the published Short is readable');
    assert.equal((await asAnon('select * from content_sources')).length, 1, 'links of unpublished items stay hidden');
  });

  test('re-ingesting a published Short keeps it published and swaps its sources safely', async () => {
    await editShort(content, 'test-short-2', (m) => {
      m.title = 'Test Short 2, edited';
      m.sources = [{ title: 'Replacement test source (not a real citation)' }];
    });
    await ingest(content, t.db, store);
    const [short] = await t.db.select('shorts', { slug: 'test-short-2' });
    assert.equal(short!.is_published, true);
    assert.equal(short!.title, 'Test Short 2, edited');
    const feed = await asAnon<{ sources: { title: string }[] }>("select sources from shorts_feed where slug = 'test-short-2'");
    assert.deepEqual(feed[0]!.sources.map((s) => s.title), ['Replacement test source (not a real citation)']);
  });

  test('a Short with no source, no reviewer or a slow-start video is refused before anything is written', async () => {
    const bad = join(work, 'bad');
    const badMedia = join(work, 'bad-media');
    await makeFixtureContent(bad, { fastStart: false });
    await editShort(bad, 'test-short-1', (m) => { m.slug = 'test-short-1'; m.sources = []; });
    await editShort(bad, 'test-short-2', (m) => { m.review = { reviewed_by: '  ', reviewed_at: '2026-12-28' }; });
    const before = (await t.db.select('shorts')).length;

    await assert.rejects(ingest(bad, t.db, new FolderStore(badMedia)), (error: unknown) => {
      assert.ok(error instanceof ContentError);
      const text = error.problems.join('\n');
      assert.match(text, /test-short-1\/short\.json: sources: every Short needs at least one source/);
      assert.match(text, /test-short-2\/short\.json: review\.reviewed_by: name the person who reviewed this/);
      assert.match(text, /test-short-3\/video\.mp4: the video is not "fast start"/);
      return true;
    });
    assert.equal((await t.db.select('shorts')).length, before);
    assert.deepEqual(await listFiles(badMedia), []);
  });

  test('the database itself refuses to publish without a reviewer or a source', async () => {
    await t.pool.query("update shorts set reviewed_by = null where slug = 'test-short-1'");
    await assert.rejects(setPublished(t.db, 'short:test-short-1', true), /needs a named reviewer and a review date/);
    await t.pool.query("update shorts set reviewed_by = 'Test Fixture' where slug = 'test-short-1'");

    await t.pool.query("delete from content_sources where item_id = (select id from shorts where slug = 'test-short-3')");
    await assert.rejects(setPublished(t.db, 'test-short-3', true), /has 0 source\(s\) and needs at least 1/);

    await assert.rejects(
      t.pool.query("delete from content_sources where item_id = (select id from shorts where slug = 'test-short-2')"),
      /unpublish it before removing sources/,
    );
  });

  test('slugs cannot change, and app users cannot write content or see private tables', async () => {
    await assert.rejects(t.pool.query("update shorts set slug = 'renamed' where slug = 'test-short-1'"), /slug is permanent/);
    await assert.rejects(asAnon("update shorts set title = 'x'"), /permission denied/);
    await assert.rejects(asAnon("insert into pillars (slug, name) values ('x', 'x')"), /permission denied/);
    await assert.rejects(asAnon('select * from access_grants'), /permission denied/);
    await assert.rejects(asAnon('select * from profiles'), /permission denied/);
  });

  test('check lists what is missing', async () => {
    const report = await check(t.db, new Date('2026-12-28T00:00:00Z'));
    assert.ok(report.problems.includes('short:test-short-3: has 0 source(s), needs 1'));
    assert.ok(report.unpublished.includes('short:test-short-1'));
    assert.equal(report.missingScheduleDays.length, 30);
  });
});
