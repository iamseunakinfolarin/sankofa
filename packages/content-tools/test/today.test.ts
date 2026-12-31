import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { check } from '../src/check.ts';
import { ContentError, ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { makeFixtureContent } from './fixtures.ts';
import { createTestDatabase } from './pgdb.ts';

const adminUrl = process.env.TEST_DATABASE_URL;

type Cards = Record<'story' | 'short' | 'proverb' | 'phrase' | 'person' | 'fact', { slug: string; language_code?: string } | null> & {
  phrases_by_language: Record<string, { slug: string }>;
};

describe('the daily schedule', { skip: adminUrl ? false : 'TEST_DATABASE_URL is not set' }, () => {
  let t: Awaited<ReturnType<typeof createTestDatabase>>;
  let work: string;
  let content: string;
  let store: FolderStore;

  /** The picks for a date, as slugs. Run as the owner, because readers may only ask about days near today. */
  const picks = async (date: string) => {
    const cards: Cards = (await t.pool.query('select public.daily_cards($1::date) as cards', [date])).rows[0].cards;
    return {
      story: cards.story?.slug ?? null,
      short: cards.short?.slug ?? null,
      proverb: cards.proverb?.slug ?? null,
      phrase: cards.phrase?.slug ?? null,
      person: cards.person?.slug ?? null,
      fact: cards.fact?.slug ?? null,
    };
  };
  const asAnon = async (sql: string) => {
    const client = await t.pool.connect();
    try {
      await client.query('begin; set local role anon');
      return (await client.query(sql)).rows;
    } finally {
      await client.query('rollback');
      client.release();
    }
  };

  before(async () => {
    t = await createTestDatabase(adminUrl!);
    work = await mkdtemp(join(tmpdir(), 'ps-today-'));
    content = join(work, 'content');
    store = new FolderStore(join(work, 'media'));
    await makeFixtureContent(content, { seconds: 1, stories: true, daily: true, schedule: true });
  });
  after(async () => {
    await t.drop();
    await rm(work, { recursive: true, force: true });
  });

  test('a bad schedule is refused and nothing is written', async () => {
    const path = join(content, 'schedule', '2027-01.json');
    const original = await readFile(path, 'utf8');
    const days = JSON.parse(original);
    days[0].short = 'test-short-1';
    days[1].proverb = 'no-such-proverb';
    days.push({ date: '2027-02-01' }, { date: '2027-01-05' });
    await writeFile(path, JSON.stringify(days));
    await assert.rejects(ingest(content, t.db, store), (error: unknown) => {
      assert.ok(error instanceof ContentError);
      assert.match(error.message, /name a story or a Short for the day, not both/);
      return true;
    });
    days[0].short = undefined;
    await writeFile(path, JSON.stringify(days));
    await assert.rejects(ingest(content, t.db, store), (error: unknown) => {
      assert.ok(error instanceof ContentError);
      assert.match(error.message, /2027-01-05: proverb "no-such-proverb" does not exist/);
      assert.match(error.message, /2027-02-01 is not a day in 2027-01/);
      assert.match(error.message, /2027-01-05 appears twice/);
      return true;
    });
    await writeFile(path, original);
    assert.equal((await t.db.select('daily_schedule')).length, 0);
    assert.equal((await t.db.select('stories')).length, 0);
  });

  test('a week of picks is ingested, and a second run changes nothing', async () => {
    const report = await ingest(content, t.db, store);
    assert.equal(report.scheduledDays.length, 6);
    await ingest(content, t.db, store);
    assert.equal((await t.db.select('daily_schedule')).length, 6);
    // The database itself refuses a day with both a story and a Short.
    const story = (await t.db.select('stories', { slug: 'test-story-1' }))[0]!.id;
    await assert.rejects(t.db.update('daily_schedule', { date: '2027-01-05' }, { story_id: story }), /daily_schedule_story_or_short/);
  });

  test('before anything is published, a day has no cards', async () => {
    assert.deepEqual(await picks('2027-01-04'), { story: null, short: null, proverb: null, phrase: null, person: null, fact: null });
  });

  test('each day of the week shows its scheduled cards, and holes fall back by rotation', async () => {
    for (const n of [1, 2, 3, 4, 5]) await setPublished(t.db, `story:test-story-${n}`, true);
    await setPublished(t.db, 'collection:test-collection', true);
    for (const n of [1, 2, 3]) {
      await setPublished(t.db, `short:test-short-${n}`, true);
      await setPublished(t.db, `proverb:test-proverb-${n}`, true);
      await setPublished(t.db, `phrase:test-phrase-${n}`, true);
      await setPublished(t.db, `fact:test-fact-${n}`, true);
    }
    await setPublished(t.db, 'person:test-person', true);

    const person = 'test-person';
    // Monday and Tuesday: exactly as scheduled. Tuesday's is a Short, so there is no story.
    assert.deepEqual(await picks('2027-01-04'), { story: 'test-story-2', short: null, proverb: 'test-proverb-2', phrase: 'test-phrase-3', person, fact: 'test-fact-3' });
    assert.deepEqual(await picks('2027-01-05'), { story: null, short: 'test-short-2', proverb: 'test-proverb-3', phrase: 'test-phrase-1', person, fact: 'test-fact-1' });
    // Wednesday has no entry: every card is picked by rotation.
    assert.deepEqual(await picks('2027-01-06'), { story: 'test-story-1', short: null, proverb: 'test-proverb-2', phrase: 'test-phrase-3', person, fact: 'test-fact-2' });
    // Thursday has no phrase: only that card falls back.
    assert.deepEqual(await picks('2027-01-07'), { story: 'test-story-4', short: null, proverb: 'test-proverb-1', phrase: 'test-phrase-1', person, fact: 'test-fact-2' });
    // Friday names a fact that is not published: only that card falls back.
    assert.deepEqual(await picks('2027-01-08'), { story: 'test-story-5', short: null, proverb: 'test-proverb-3', phrase: 'test-phrase-2', person, fact: 'test-fact-1' });
    assert.deepEqual(await picks('2027-01-09'), { story: 'test-story-1', short: null, proverb: 'test-proverb-2', phrase: 'test-phrase-3', person, fact: 'test-fact-1' });
    assert.deepEqual(await picks('2027-01-10'), { story: null, short: 'test-short-3', proverb: 'test-proverb-1', phrase: 'test-phrase-1', person, fact: 'test-fact-2' });
  });

  test('rotation does not repeat until the list runs out, and phrase languages take turns', async () => {
    const days = ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-06'];
    const all = [];
    for (const day of days) all.push(await picks(day));
    assert.equal(new Set(all.slice(0, 5).map((d) => d.story)).size, 5);
    assert.equal(all[5]!.story, all[0]!.story);
    assert.equal(new Set(all.slice(0, 3).map((d) => d.proverb)).size, 3);
    assert.equal(new Set(all.slice(0, 3).map((d) => d.phrase)).size, 3);

    const cards: Cards = (await t.pool.query("select public.daily_cards('2027-03-01') as cards")).rows[0].cards;
    assert.deepEqual(Object.keys(cards.phrases_by_language).sort(), ['ig', 'sw', 'yo']);
    assert.equal(cards.phrases_by_language.yo!.slug, 'test-phrase-1');
  });

  test('a reader gets yesterday to tomorrow in one request, and cannot see the schedule beyond', async () => {
    const proverb = (await t.db.select('proverbs', { slug: 'test-proverb-3' }))[0]!.id;
    await t.pool.query(
      "insert into daily_schedule (date, proverb_id) select (now() at time zone 'utc')::date + n, $1 from unnest(array[0, 400]) n on conflict (date) do update set proverb_id = excluded.proverb_id",
      [proverb],
    );
    const rows = await asAnon("select date::text, cards from today_cards order by date");
    assert.equal(rows.length, 3);
    assert.equal(rows[1].cards.proverb.slug, 'test-proverb-3');
    assert.ok(rows[1].cards.story && rows[1].cards.person && rows[1].cards.fact && rows[1].cards.phrase);
    assert.equal((await asAnon("select 1 from daily_schedule where date > (now() at time zone 'utc')::date + 1")).length, 0);
    await assert.rejects(asAnon("insert into daily_schedule (date) values ('2030-01-01')"), /permission denied/);
  });

  test('content:check lists scheduled items that are not published', async () => {
    const report = await check(t.db, new Date('2027-01-04T12:00:00Z'));
    assert.deepEqual(
      report.problems.filter((p) => p.startsWith('schedule')),
      ['schedule 2027-01-08: fact:test-fact-draft is not published, so the app will pick another'],
    );
    assert.ok(report.missingScheduleDays.includes('2027-01-06'));
    assert.ok(!report.missingScheduleDays.includes('2027-01-07'));
  });
});
