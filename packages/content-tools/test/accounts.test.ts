import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { makeFixtureContent } from './fixtures.ts';
import { createTestDatabase } from './pgdb.ts';

const adminUrl = process.env.TEST_DATABASE_URL;

describe('accounts and Explore', { skip: adminUrl ? false : 'TEST_DATABASE_URL is not set' }, () => {
  let t: Awaited<ReturnType<typeof createTestDatabase>>;
  let work: string;
  const ada = '11111111-1111-4111-8111-111111111111';
  const bola = '22222222-2222-4222-8222-222222222222';

  /** Runs statements the way the app would for a signed-in reader, or with no reader for the public key. */
  const as = async (user: string | null, sql: string, params: unknown[] = [], keep = false) => {
    const client = await t.pool.connect();
    try {
      await client.query('begin');
      await client.query(`set local role ${user ? 'authenticated' : 'anon'}`);
      if (user) await client.query(`select set_config('request.jwt.claim.sub', $1, true)`, [user]);
      const result = await client.query(sql, params);
      await client.query(keep ? 'commit' : 'rollback');
      return result;
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
  };
  const write = (user: string | null, sql: string, params: unknown[] = []) => as(user, sql, params, true);

  before(async () => {
    t = await createTestDatabase(adminUrl!);
    work = await mkdtemp(join(tmpdir(), 'ps-accounts-'));
    await makeFixtureContent(join(work, 'content'), { seconds: 1, stories: true, daily: true });
    await ingest(join(work, 'content'), t.db, new FolderStore(join(work, 'media')));
    await t.pool.query('insert into auth.users (id) values ($1), ($2)', [ada, bola]);
  });
  after(async () => {
    await t.drop();
    await rm(work, { recursive: true, force: true });
  });

  test('Explore offers nothing until something is published', async () => {
    assert.equal((await as(null, 'select * from explore_index')).rowCount, 0);
    assert.equal((await as(null, 'select * from explore_items')).rowCount, 0);
  });

  test('Explore gathers published items under each pillar, country, era and person', async () => {
    for (const n of [1, 2, 3, 4]) await setPublished(t.db, `story:test-story-${n}`, true);
    for (const n of [1, 2, 3]) {
      await setPublished(t.db, `short:test-short-${n}`, true);
      await setPublished(t.db, `fact:test-fact-${n}`, true);
    }
    await setPublished(t.db, 'person:test-person', true);

    const index = (await as(null, 'select kind, slug, item_count from explore_index order by kind, slug')).rows;
    type IndexRow = { kind: string; slug: string; item_count: number };
    const kinds: Record<string, IndexRow[]> = {};
    for (const row of index as IndexRow[]) (kinds[row.kind] ??= []).push(row);
    assert.deepEqual(kinds.country!.map((r) => r.slug), ['ML', 'NG']);
    assert.deepEqual(kinds.era!.map((r) => r.slug), ['medieval']);
    assert.deepEqual(kinds.person!.map((r) => r.slug), ['test-person']);
    // Four stories, three Shorts and three facts; the fifth story is not published.
    assert.equal(kinds.pillar!.reduce((sum, r) => sum + r.item_count, 0), 10);

    const under = async (kind: string, slug: string) =>
      (await as(null, 'select item_type, item_slug from explore_items where tag_kind = $1 and tag_slug = $2 order by 1, 2', [kind, slug])).rows.map(
        (r) => `${r.item_type}:${r.item_slug}`,
      );
    const nigeria = await under('country', 'NG');
    assert.ok(nigeria.includes('story:test-story-1') && nigeria.includes('story:test-story-3'));
    assert.ok(!nigeria.includes('story:test-story-2') && !nigeria.includes('story:test-story-5'));
    assert.ok(nigeria.includes('person:test-person'));
    // A Short is found through the story it retells.
    assert.ok(nigeria.some((i) => i.startsWith('short:')));
    const medieval = await under('era', 'medieval');
    assert.ok(medieval.includes('story:test-story-1') && !medieval.includes('story:test-story-5'));
    await assert.rejects(write(null, "delete from content_tags"), /permission denied/);
  });

  test('an account cannot be created for a reader under 13', async () => {
    await assert.rejects(write(ada, "insert into profiles (user_id, age_band) values ($1, 'under_13')", [ada]), /profiles_age_band_check/);
    await write(ada, "insert into profiles (user_id, age_band) values ($1, '13_plus')", [ada]);
    await write(bola, "insert into profiles (user_id, age_band) values ($1, '13_plus')", [bola]);
    await assert.rejects(write(ada, "update profiles set age_band = 'under_13' where user_id = $1", [ada]), /profiles_age_band_check/);
  });

  test('a reader sees and changes only their own rows', async () => {
    const story = (await t.db.select('stories', { slug: 'test-story-1' }))[0]!.id;
    const short = (await t.db.select('shorts', { slug: 'test-short-1' }))[0]!.id;
    const language = (await t.db.select('languages', { code: 'yo' }))[0]!.id;
    for (const user of [ada, bola]) {
      await write(user, "insert into saves (user_id, item_type, item_id) values ($1, 'story', $2)", [user, story]);
      await write(user, "insert into saves (user_id, item_type, item_id, block_id) values ($1, 'story', $2, 'b2')", [user, story]);
      await write(user, "insert into likes (user_id, item_type, item_id) values ($1, 'short', $2)", [user, short]);
      await write(user, 'insert into reading_progress (user_id, story_id, position, block_id) values ($1, $2, 0.4, $3)', [user, story, 'b2']);
      await write(user, 'insert into watch_progress (user_id, short_id, completed_at) values ($1, $2, now())', [user, short]);
      await write(user, "insert into daily_opens (user_id, date) values ($1, '2027-01-04')", [user]);
      // A second phone records the same day: accepted, not an error.
      await write(user, "insert into daily_opens (user_id, date) values ($1, '2027-01-04') on conflict do nothing", [user]);
      await write(user, 'update profiles set favorite_language_id = $2 where user_id = $1', [user, language]);
    }
    for (const table of ['saves', 'likes', 'reading_progress', 'watch_progress', 'daily_opens', 'profiles']) {
      const mine = await as(ada, `select user_id from ${table}`);
      assert.ok(mine.rowCount! > 0, table);
      assert.ok(mine.rows.every((r) => r.user_id === ada), `${table} shows another reader's rows`);
      assert.equal((await as(null, `select 1 from ${table}`).catch(() => ({ rowCount: 0 }))).rowCount, 0, `${table} is readable without an account`);
    }
    // Writing as someone else is refused; changing or deleting their rows touches nothing.
    await assert.rejects(write(ada, "insert into saves (user_id, item_type, item_id) values ($1, 'short', $2)", [bola, short]), /row-level security/);
    await assert.rejects(write(ada, "insert into daily_opens (user_id, date) values ($1, '2027-01-05')", [bola]), /row-level security/);
    assert.equal((await write(ada, 'delete from saves where user_id = $1', [bola])).rowCount, 0);
    assert.equal((await write(ada, 'update reading_progress set position = 1 where user_id = $1', [bola])).rowCount, 0);
    assert.equal((await write(ada, "update profiles set age_band = '13_plus' where user_id = $1", [bola])).rowCount, 0);
    assert.equal((await t.pool.query('select count(*)::int as n from saves where user_id = $1', [bola])).rows[0].n, 2);
  });

  test('deleting an account removes everything of that reader, and only theirs', async () => {
    await assert.rejects(write(null, 'select delete_my_account()'), /permission denied/);
    await write(ada, 'select delete_my_account()');
    for (const table of ['saves', 'likes', 'reading_progress', 'watch_progress', 'daily_opens', 'profiles']) {
      const rows = (await t.pool.query(`select user_id from ${table}`)).rows;
      assert.ok(rows.length > 0 && rows.every((r) => r.user_id === bola), table);
    }
    assert.equal((await t.pool.query('select count(*)::int as n from auth.users')).rows[0].n, 1);
  });
});
