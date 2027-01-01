import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { launchReadiness } from '../src/launch.ts';
import { setPublished } from '../src/publish.ts';
import { makeFixtureContent } from './fixtures.ts';
import { createTestDatabase } from './pgdb.ts';

const adminUrl = process.env.TEST_DATABASE_URL;

describe('access: free and paid', { skip: adminUrl ? false : 'TEST_DATABASE_URL is not set' }, () => {
  let t: Awaited<ReturnType<typeof createTestDatabase>>;
  let work: string;
  // ada subscribes, bola is free with a session, carl's subscription ran out, dede is used for events.
  const ada = '11111111-1111-4111-8111-111111111111';
  const bola = '22222222-2222-4222-8222-222222222222';
  const carl = '33333333-3333-4333-8333-333333333333';
  const dede = '44444444-4444-4444-8444-444444444444';
  const eze = '55555555-5555-4555-8555-555555555555';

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
  const owner = (sql: string, params: unknown[] = []) => t.pool.query(sql, params);
  const slugs = async (user: string | null, from: string) => (await as(user, `select slug from ${from} order by slug`)).rows.map((r) => r.slug as string);
  const id = async (table: string, slug: string) => (await owner(`select id from ${table} where slug = $1`, [slug])).rows[0].id as string;
  const today = new Date().toISOString().slice(0, 10);
  const day = (offset: number) => new Date(Date.parse(today) + offset * 86400000).toISOString().slice(0, 10);
  /** The readers who must be treated as free: no session, a session with no grant, a lapsed subscriber. */
  const free = [null, bola, carl];

  before(async () => {
    t = await createTestDatabase(adminUrl!);
    work = await mkdtemp(join(tmpdir(), 'ps-access-'));
    await makeFixtureContent(join(work, 'content'), { seconds: 1, stories: true, daily: true });
    await ingest(join(work, 'content'), t.db, new FolderStore(join(work, 'media')));
    for (const n of [1, 2, 3, 4, 5]) await setPublished(t.db, `story:test-story-${n}`, true);
    await setPublished(t.db, 'collection:test-collection', true);
    for (const n of [1, 2, 3]) await setPublished(t.db, `short:test-short-${n}`, true);
    for (const type of ['proverb', 'phrase', 'fact']) {
      const rows = (await owner(`select slug from ${type}s where slug like 'test-${type}-%' and slug not like '%draft%'`)).rows;
      for (const row of rows) await setPublished(t.db, `${type}:${row.slug}`, true);
    }
    await setPublished(t.db, 'person:test-person', true);
    await setPublished(t.db, 'person:test-living-person', true).catch(() => undefined);
    // Two more Shorts and a second Great African, copied from the placeholders, so limits can be reached.
    await owner(`set session_replication_role = replica`);
    await owner(`insert into shorts (slug, story_id, pillar_id, title, description, is_dramatized, duration_ms, video_key, poster_key, captions_key, sort_order, reviewed_by, reviewed_at, is_published, published_at)
      select 'test-short-' || n, null, pillar_id, 'Test Short ' || n, description, is_dramatized, duration_ms, video_key, poster_key, captions_key, n, reviewed_by, reviewed_at, true, now()
      from shorts, generate_series(4, 5) n where slug = 'test-short-1'`);
    await owner(`insert into people (slug, name, is_living, summary, profile, is_featured, reviewed_by, reviewed_at, is_published, published_at)
      select 'paid-person', 'Paid Person', false, summary, profile, true, reviewed_by, reviewed_at, true, now() from people where slug = 'test-person'`);
    await owner(`insert into phrases (slug, language_id, original_text, literal_translation, usage_note, audio_key, speaker_credit, reviewed_by, reviewed_at, is_published, published_at)
      select 'more-phrase-' || n, language_id, original_text, literal_translation, usage_note, audio_key, speaker_credit, reviewed_by, reviewed_at, true, now()
      from phrases, generate_series(1, 12) n where slug = 'test-phrase-1'`);
    await owner(`set session_replication_role = origin`);
    // Today's picks: story 4 yesterday and today, a Short tomorrow; proverb 1, phrase 1 and Test Person every day.
    for (const offset of [-1, 0, 1]) {
      await owner(
        `insert into daily_schedule (date, story_id, short_id, proverb_id, phrase_id, person_id, fact_id) values ($1, $2, $3, $4, $5, $6, $7)
         on conflict (date) do update set story_id = excluded.story_id, short_id = excluded.short_id, proverb_id = excluded.proverb_id, phrase_id = excluded.phrase_id, person_id = excluded.person_id, fact_id = excluded.fact_id`,
        [day(offset), offset < 1 ? await id('stories', 'test-story-4') : null, offset < 1 ? null : await id('shorts', 'test-short-5'),
          await id('proverbs', 'test-proverb-1'), await id('phrases', 'test-phrase-1'), await id('people', 'test-person'), await id('facts', 'test-fact-1')],
      );
    }
    await owner('insert into auth.users (id) values ($1), ($2), ($3), ($4), ($5)', [ada, bola, carl, dede, eze]);
    await owner(`insert into access_grants (user_id, source, starts_at, ends_at) values ($1, 'subscription:annual', now() - interval '1 day', now() + interval '30 days')`, [ada]);
    await owner(`insert into access_grants (user_id, source, starts_at, ends_at) values ($1, 'subscription:monthly', now() - interval '40 days', now() - interval '1 minute')`, [carl]);
  });
  after(async () => {
    await t.drop();
    await rm(work, { recursive: true, force: true });
  });

  test('stories: free readers get the first of the collection and the story of the day; the rest is a preview', async () => {
    for (const reader of free) {
      const pages = (await as(reader, 'select slug, is_locked, blocks from story_page order by slug')).rows;
      assert.deepEqual(pages.map((p) => [p.slug, p.is_locked]), [
        ['test-story-1', false], ['test-story-2', true], ['test-story-3', true], ['test-story-4', false], ['test-story-5', true],
      ]);
      const open = pages[0]!.blocks as { type: string }[];
      const locked = pages[1]!.blocks as { type: string }[];
      assert.ok(open.length > 3, 'an open story has its whole text');
      assert.ok(locked.length >= 1 && locked.length < open.length, 'a locked story has a preview only');
      assert.equal(locked.at(-1)!.type, 'paragraph');
      assert.equal(locked.filter((b) => b.type === 'paragraph').length, 1, 'the preview stops at the first paragraph');
      // Asking the table directly, past the view, gives nothing more.
      assert.equal((await as(reader, 'select story_id from story_bodies')).rowCount, 2);
      const catalog = (await as(reader, 'select slug, is_locked from stories_catalog order by slug')).rows;
      assert.deepEqual(catalog.map((c) => c.is_locked), [false, true, true, false, true]);
    }
  });

  test('stories: a subscriber gets every story in full', async () => {
    const pages = (await as(ada, 'select is_locked, jsonb_array_length(blocks) as n from story_page')).rows;
    assert.equal(pages.length, 5);
    assert.ok(pages.every((p) => !p.is_locked && p.n > 3));
    assert.equal((await as(ada, 'select story_id from story_bodies')).rowCount, 5);
    assert.ok((await as(ada, 'select is_locked from stories_catalog')).rows.every((r) => !r.is_locked));
  });

  test('proverbs and phrases: today\'s only for free readers, the archive for subscribers', async () => {
    const all = { proverbs: await slugs(ada, 'proverbs_list'), phrases: await slugs(ada, 'phrases_list') };
    assert.ok(all.proverbs.length >= 3 && all.phrases.length >= 3);
    for (const reader of free) {
      assert.deepEqual(await slugs(reader, 'proverbs_list'), ['test-proverb-1']);
      assert.deepEqual(await slugs(reader, 'proverbs'), ['test-proverb-1']);
      // The day's phrase, and the day's phrase in each other language for readers with a favorite.
      const phrases = await slugs(reader, 'phrases_list');
      assert.ok(phrases.includes('test-phrase-1'));
      assert.ok(phrases.length < all.phrases.length, 'the phrase archive is not open');
      assert.deepEqual(await slugs(reader, 'phrases'), phrases);
      const languages = (await as(reader, 'select distinct language_code from phrases_list')).rowCount!;
      assert.ok(phrases.length <= languages * 3);
      // A recording's address is only given out with its phrase.
      assert.equal((await as(reader, `select audio_key from phrases where slug = $1`, [all.phrases.find((s) => !phrases.includes(s))])).rowCount, 0);
    }
  });

  test('Great Africans: today\'s only for free readers; people named in stories stay readable', async () => {
    for (const reader of free) {
      assert.deepEqual(await slugs(reader, 'people_list'), ['test-person']);
      assert.equal((await as(reader, `select 1 from person_page where slug = 'paid-person'`)).rowCount, 0);
      assert.equal((await as(reader, `select 1 from people where slug = 'paid-person'`)).rowCount, 0);
      assert.equal((await as(reader, `select 1 from person_page where slug = 'test-person'`)).rowCount, 1);
    }
    assert.deepEqual(await slugs(ada, 'people_list'), ['paid-person', 'test-person']);
    assert.equal((await as(ada, `select 1 from person_page where slug = 'paid-person'`)).rowCount, 1);
  });

  test('facts, the Shorts feed and the story listings stay open to everyone', async () => {
    for (const reader of [...free, ada]) {
      assert.equal((await slugs(reader, 'shorts_feed')).length, 5);
      assert.equal((await slugs(reader, 'stories_list')).length, 5);
      assert.ok((await slugs(reader, 'facts_list')).length >= 3);
    }
  });

  test('Today is the same for every reader, and only yesterday to tomorrow can be asked for', async () => {
    const paid = (await as(ada, 'select date::text, cards from today_cards order by date')).rows;
    assert.equal(paid.length, 3);
    assert.equal(paid[1]!.cards.story.slug, 'test-story-4');
    assert.equal(paid[2]!.cards.short.slug, 'test-short-5');
    for (const reader of free) {
      assert.deepEqual((await as(reader, 'select date::text, cards from today_cards order by date')).rows, paid);
      await assert.rejects(as(reader, 'select daily_cards($1)', [day(0)]), /permission denied/);
      assert.equal((await as(reader, 'select daily_cards_for_reader($1) as c', [day(40)])).rows[0].c, null);
      assert.equal((await as(reader, 'select daily_cards_for_reader($1) as c', [day(-40)])).rows[0].c, null);
    }
    // Scripts (no reader role) may work out any day, as the web demo builder does.
    assert.ok((await owner('select daily_cards_for_reader($1) as c', [day(40)])).rows[0].c);
  });

  test('Shorts: any three a day, counted once each, by the reader\'s own day', async () => {
    const short = async (n: number) => id('shorts', `test-short-${n}`);
    const start = async (user: string, n: number, d: string) => (await as(user, 'select start_short($1, $2) as r', [await short(n), d], true)).rows[0].r;
    await assert.rejects(as(null, 'select start_short($1, $2)', [await short(1), today]), /permission denied/);

    assert.deepEqual(await start(bola, 1, today), { allowed: true, subscribed: false, used: 1, limit: 3 });
    assert.equal((await start(bola, 2, today)).used, 2);
    assert.equal((await start(bola, 1, today)).used, 2, 'watching the same Short again is not counted');
    assert.equal((await start(bola, 5, today)).used, 2, 'a Short on a Today card is free and not counted');
    assert.equal((await start(bola, 3, today)).used, 3);
    assert.deepEqual(await start(bola, 4, today), { allowed: false, subscribed: false, used: 3, limit: 3 });
    assert.equal((await start(bola, 2, today)).allowed, true, 'the three already started still play');
    // A new day for the reader starts a new count.
    assert.equal((await start(bola, 4, day(1))).allowed, true);
    // A day the server cannot believe counts as the server's day.
    assert.equal((await start(bola, 4, day(9))).allowed, false);
    assert.equal((await start(bola, 4, '2020-01-01')).allowed, false);
    // Both at once: only one of two new Shorts may take the last place.
    await owner(`delete from usage_events where user_id = $1 and day = $2 and item_id = $3`, [bola, today, await short(3)]);
    const both = await Promise.all([start(bola, 3, today), start(bola, 4, today)]);
    assert.equal(both.filter((r) => r.allowed).length, 1);

    // A lapsed subscriber is counted like anyone else; a subscriber is never counted.
    for (const n of [1, 2, 3]) assert.equal((await start(carl, n, today)).allowed, true);
    assert.equal((await start(carl, 4, today)).allowed, false);
    for (const n of [1, 2, 3, 4]) assert.deepEqual(await start(ada, n, today), { allowed: true, subscribed: true, used: 0, limit: 3 });
    assert.equal((await owner(`select 1 from usage_events where user_id = $1`, [ada])).rowCount, 0);
    await assert.rejects(start(bola, 1, today).then(() => as(bola, 'select start_short($1, $2)', ['99999999-9999-4999-8999-999999999999', today])), /no such Short/);
    // One reader's count is theirs alone, and cannot be written by hand.
    assert.equal((await as(bola, 'select 1 from usage_events')).rows.length, (await owner('select 1 from usage_events where user_id = $1', [bola])).rowCount);
    await assert.rejects(as(bola, `delete from usage_events`), /permission denied/);
    await assert.rejects(as(bola, `insert into access_grants (user_id, source) values ($1, 'me')`, [bola]), /permission denied/);
  });

  test('what the app is told about access', async () => {
    assert.equal((await as(null, 'select access_status() as s')).rows[0].s.subscribed, false);
    assert.equal((await as(bola, 'select access_status() as s')).rows[0].s.subscribed, false);
    assert.equal((await as(carl, 'select access_status() as s')).rows[0].s.subscribed, false);
    const status = (await as(ada, 'select access_status() as s')).rows[0].s;
    assert.equal(status.subscribed, true);
    assert.ok(Date.parse(status.ends_at) > Date.now());
    const counts = (await as(null, 'select library_counts() as c')).rows[0].c;
    assert.deepEqual([counts.stories, counts.shorts, counts.people], [5, 5, 2]);
  });

  test('subscription events: purchase, renewal, expiry, refund, repeats and events out of order', async () => {
    const event = (eventId: string, type: string, user: string | null, product: string | null, expires: string | null, at: string, endsNow = false, from: string[] | null = null) =>
      owner('select apply_subscription_event($1, $2, $3, $4, $5, $6, $7, $8) as r', [eventId, type, user, product, expires, at, endsNow, from]).then((r) => r.rows[0].r as string);
    const ago = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
    const ahead = (days: number) => new Date(Date.now() + days * 86400000).toISOString();
    const has = async (user: string) => (await as(user, 'select has_access() as a')).rows[0].a as boolean;

    await assert.rejects(as(dede, `select apply_subscription_event('x', 'INITIAL_PURCHASE', $1, 'annual', now() + interval '1 year', now())`, [dede]), /permission denied/);
    await assert.rejects(as(dede, 'select * from subscription_events'), /permission denied/);
    assert.equal(await has(dede), false);

    // A trial starts: access at once.
    assert.equal(await event('e1', 'INITIAL_PURCHASE', dede, 'annual', ahead(7), ago(60)), 'applied');
    assert.equal(await has(dede), true);
    assert.equal((await as(dede, 'select blocks from story_page where not is_locked')).rowCount, 5);
    // The same event again changes nothing.
    assert.equal(await event('e1', 'INITIAL_PURCHASE', dede, 'annual', ahead(7), ago(60)), 'duplicate');
    // The trial converts.
    assert.equal(await event('e2', 'RENEWAL', dede, 'annual', ahead(372), ago(30)), 'applied');
    // A cancellation keeps access until the period ends.
    assert.equal(await event('e3', 'CANCELLATION', dede, 'annual', ahead(372), ago(20)), 'applied');
    assert.equal(await has(dede), true);
    // An older event arriving late does not undo a newer one.
    assert.equal(await event('e0', 'EXPIRATION', dede, 'annual', ago(600), ago(500), true), 'stale');
    assert.equal(await has(dede), true);
    assert.equal((await owner(`select count(*)::int as n from access_grants where user_id = $1`, [dede])).rows[0].n, 1);
    // A refund ends access at once, whatever the period said.
    assert.equal(await event('e4', 'CANCELLATION', dede, 'annual', ahead(372), ago(10), true), 'applied');
    assert.equal(await has(dede), false);
    assert.equal((await as(dede, 'select 1 from story_page where not is_locked')).rowCount, 2);
    assert.deepEqual((await owner(`select is_active from subscriptions where user_id = $1`, [dede])).rows, [{ is_active: false }]);
    // Buying again works.
    assert.equal(await event('e5', 'INITIAL_PURCHASE', dede, 'monthly', ahead(30), ago(5)), 'applied');
    assert.equal(await has(dede), true);
    // The period runs out.
    assert.equal(await event('e6', 'EXPIRATION', dede, 'monthly', ago(1), ago(1), true), 'applied');
    assert.equal(await has(dede), false);

    // A purchase restored under another account moves to it.
    assert.equal(await event('e7', 'INITIAL_PURCHASE', dede, 'monthly', ahead(30), ago(0.5)), 'applied');
    assert.equal(await event('e8', 'TRANSFER', eze, null, null, ago(0.2), false, [dede]), 'applied');
    assert.equal(await has(dede), false);
    assert.equal(await has(eze), true);

    // Events for nobody we know are recorded and change nothing.
    assert.equal(await event('e9', 'INITIAL_PURCHASE', '99999999-9999-4999-8999-999999999999', 'annual', ahead(7), ago(1)), 'unknown_user');
    assert.equal(await event('e10', 'INITIAL_PURCHASE', null, 'annual', ahead(7), ago(1)), 'unknown_user');
    assert.equal((await owner('select count(*)::int as n from subscription_events')).rows[0].n, 11);
    // Deleting the account removes the reader's subscription rows and grants.
    await owner('delete from auth.users where id = $1', [eze]);
    assert.equal((await owner('select 1 from access_grants where user_id = $1', [eze])).rowCount, 0);
  });
  test('share previews show every published item, but never the paid remainder', async () => {
    const preview = async (type: string, slug: string) => (await as(null, 'select share_preview($1, $2) as p', [type, slug])).rows[0].p;
    const story = await preview('story', 'test-story-2');
    assert.equal(story.title, 'Test Story 2');
    assert.equal(story.opening.filter((b: { type: string }) => b.type === 'paragraph').length, 1, 'a story gives its opening only');
    assert.ok(story.sources.length >= 2);
    const proverb = await preview('proverb', 'test-proverb-2');
    assert.ok(proverb.title && proverb.summary);
    assert.deepEqual(Object.keys(proverb).sort(), ['kicker', 'slug', 'summary', 'title', 'type'], 'no meaning, story or recording');
    const person = await preview('person', 'paid-person');
    assert.equal(person.title, 'Paid Person');
    assert.equal(person.profile, undefined);
    const short = await preview('short', 'test-short-1');
    assert.ok(short.image_key);
    assert.equal(short.video_key, undefined, 'a Short gives its poster, not its video');
    assert.ok((await preview('phrase', 'test-phrase-1')).title);
    assert.equal((await preview('phrase', 'test-phrase-1')).audio_key, undefined);
    assert.ok((await preview('fact', 'test-fact-1')).title);
    assert.equal(await preview('story', 'no-such-story'), null);
    assert.equal(await preview('fact', 'test-fact-draft'), null, 'unpublished items have no page');
    assert.equal(await preview('secrets', 'x'), null);
  });

  test('link opens are anonymous totals; attribution and events need a session', async () => {
    const open = (type: string, slug: string, source: string | null, campaign: string | null = null) =>
      as(null, 'select count_link_open($1, $2, $3, $4)', [type, slug, source, campaign], true);
    await open('story', 'test-story-1', 'sahara-web', 'launch');
    await open('story', 'test-story-1', 'sahara-web', 'launch');
    await open('story', 'test-story-1', 'Sahara-YouTube');
    await open('story', 'test-story-1', '<script>alert(1)</script>');
    await open('story', 'test-story-1', null);
    await open('story', 'no-such-story', 'sahara-web');
    const rows = (await owner(`select source, campaign, opens from link_opens order by source, campaign`)).rows;
    assert.deepEqual(rows, [
      { source: '', campaign: '', opens: 2 },
      { source: 'sahara-web', campaign: 'launch', opens: 2 },
      { source: 'sahara-youtube', campaign: '', opens: 1 },
    ]);
    await assert.rejects(as(null, 'select * from link_opens'), /permission denied/);
    await assert.rejects(as(bola, 'select * from growth_report'), /permission denied/);

    // No session (which is every child): nothing can be recorded.
    await assert.rejects(as(null, `select record_attribution('sahara-web')`), /permission denied/);
    await assert.rejects(as(null, `select track('open')`), /permission denied/);

    const attribute = async (user: string, source: string, campaign: string | null = null) =>
      (await as(user, 'select record_attribution($1, $2) as r', [source, campaign], true)).rows[0].r;
    assert.equal(await attribute(bola, 'sahara-web', 'launch'), true);
    assert.equal(await attribute(bola, 'sahara-facebook'), false, 'the first source stays');
    assert.equal(await attribute(carl, 'not a label!'), false);
    assert.equal(await attribute(carl, 'sahara-youtube'), true);
    assert.deepEqual((await owner(`select source, campaign from attribution where user_id = $1`, [bola])).rows, [{ source: 'sahara-web', campaign: 'launch' }]);
    assert.equal((await as(carl, 'select 1 from attribution')).rowCount, 1, 'a reader sees only their own');

    for (const kind of ['open', 'open', 'first_story', 'first_story', 'made-up']) await as(bola, 'select track($1, $2)', [kind, today], true);
    assert.equal((await owner(`select count(*)::int as n from usage_events where user_id = $1 and kind in ('open', 'first_story', 'made-up')`, [bola])).rows[0].n, 2);
    // Bola first opened eight days ago, and starts a trial that converts.
    await owner(`insert into usage_events (user_id, kind, day) values ($1, 'open', $2)`, [bola, day(-8)]);
    const at = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
    const far = new Date(Date.now() + 30 * 86400000).toISOString();
    assert.equal((await owner('select apply_subscription_event($1, $2, $3, $4, $5, $6, false, null, true) as r', ['g1', 'INITIAL_PURCHASE', bola, 'annual', far, at(9)])).rows[0].r, 'applied');
    assert.equal((await owner('select apply_subscription_event($1, $2, $3, $4, $5, $6, false, null, false) as r', ['g2', 'RENEWAL', bola, 'annual', far, at(5)])).rows[0].r, 'applied');
    await as(carl, 'select track($1, $2)', ['open', today], true);

    const report = (await owner(`select * from growth_report where source like 'sahara%' order by source`)).rows;
    assert.deepEqual(report, [
      { source: 'sahara-web', campaign: 'launch', link_opened: 2, installs: 1, first_story_read: 1, day7_return: 1, trial_started: 1, subscribed: 1 },
      { source: 'sahara-youtube', campaign: '', link_opened: 1, installs: 1, first_story_read: 0, day7_return: 0, trial_started: 0, subscribed: 0 },
    ]);
  });
  test('launch readiness says no to placeholder content, and the weekly funnel adds up', async () => {
    const report = await launchReadiness(t.db, new Date());
    assert.equal(report.ready, false);
    const stories = report.lines.find((l) => l.name === 'Stories')!;
    assert.deepEqual([stories.have, stories.need, stories.ok], [5, 60, false]);
    assert.ok(report.problems.some((p) => /Stories: "test-story-1" is published but reads like a stand-in/.test(p)));
    // With small targets and no stand-in check to fail, the same content passes the counts.
    const small = await launchReadiness(t.db, new Date(), { stories: 5, shorts: 5, proverbs: 1, phrases: 1, people: 2, facts: 1, scheduledDays: 0 });
    assert.ok(small.lines.every((l) => l.ok));

    const weeks = (await owner('select sum(link_opened)::int as links, sum(new_readers)::int as readers, sum(first_story_read)::int as stories, sum(trial_started)::int as trials, sum(subscribed)::int as paid from growth_weekly')).rows[0];
    assert.deepEqual([weeks.links, weeks.readers, weeks.stories], [5, 2, 1]);
    // Earlier tests in this file also record purchases.
    assert.ok(weeks.trials >= 1 && weeks.paid >= 1);
    await assert.rejects(as(bola, 'select * from growth_weekly'), /permission denied/);
  });
});
