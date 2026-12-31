import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ContentError, ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { assignBlockIds, parseStoryFile } from '../src/story.ts';
import { makeFixtureContent } from './fixtures.ts';
import { createTestDatabase } from './pgdb.ts';

const adminUrl = process.env.TEST_DATABASE_URL;

type Block = { id: string; type: string; text?: string; image_key?: string; width?: number; is_illustration?: boolean };

describe('story files', () => {
  test('a story file is split into a header and blocks', () => {
    const story = parseStoryFile('---\ntitle: T\n---\n\nFirst *one*.\nStill first.\n\n## Heading\n\n> Quoted\n> words\n\n![](a.jpg)\n\nLast.\n');
    assert.deepEqual(story.problems, []);
    assert.deepEqual(story.header, { title: 'T' });
    assert.deepEqual(story.blocks, [
      { type: 'paragraph', text: 'First *one*. Still first.' },
      { type: 'heading', text: 'Heading' },
      { type: 'quote', text: 'Quoted words' },
      { type: 'image', file: 'a.jpg' },
      { type: 'paragraph', text: 'Last.' },
    ]);
    assert.match(parseStoryFile('no header').problems[0]!, /must start with a header/);
    assert.match(parseStoryFile('---\ntitle: T\n---\n# Title\n\nText').problems[0]!, /title goes in the header/);
  });

  test('block ids survive edits, moves, insertions and removals', () => {
    const p = (text: string) => ({ type: 'paragraph', text });
    const first = assignBlockIds([p('one'), p('two'), p('three')], [], 1);
    assert.deepEqual(first.blocks.map((b) => b.id), ['b1', 'b2', 'b3']);

    // "two" is edited and a new paragraph is added above it.
    const second = assignBlockIds([p('one'), p('new'), p('two, edited'), p('three')], first.blocks, first.nextNumber);
    assert.deepEqual(second.blocks.map((b) => b.id), ['b1', 'b4', 'b2', 'b3']);

    // The first and the last paragraph are edited, and two unchanged ones swap places.
    const moved = assignBlockIds([p('one!'), p('two, edited'), p('new'), p('three?')], second.blocks, second.nextNumber);
    assert.deepEqual(moved.blocks.map((b) => b.id), ['b1', 'b2', 'b4', 'b3']);

    // A removed block's id is never given to a later block.
    const third = assignBlockIds([p('one!')], moved.blocks, moved.nextNumber);
    const fourth = assignBlockIds([p('one!'), { type: 'heading', text: 'h' }], third.blocks, third.nextNumber);
    assert.deepEqual(fourth.blocks.map((b) => b.id), ['b1', 'b5']);
  });
});

describe('stories pipeline', { skip: adminUrl ? false : 'TEST_DATABASE_URL is not set' }, () => {
  let t: Awaited<ReturnType<typeof createTestDatabase>>;
  let work: string;
  let content: string;
  let store: FolderStore;
  const storyFile = (n: number) => join(content, 'collections', 'test-collection', `test-story-${n}.md`);

  before(async () => {
    t = await createTestDatabase(adminUrl!);
    work = await mkdtemp(join(tmpdir(), 'ps-stories-'));
    content = join(work, 'content');
    store = new FolderStore(join(work, 'media'));
    await makeFixtureContent(content, { stories: true });
  });

  after(async () => {
    await t?.drop();
    if (work) await rm(work, { recursive: true, force: true });
  });

  async function asAnon<T>(sql: string): Promise<T[]> {
    const client = await t.pool.connect();
    try {
      await client.query('begin; set local role anon');
      return (await client.query(sql)).rows as T[];
    } finally {
      await client.query('rollback');
      client.release();
    }
  }

  async function edit(n: number, change: (text: string) => string): Promise<void> {
    await writeFile(storyFile(n), change(await readFile(storyFile(n), 'utf8')));
  }

  const blocksOf = async (slug: string) =>
    (await t.pool.query('select blocks from story_bodies b join stories s on s.id = b.story_id where s.slug = $1', [slug])).rows[0].blocks as Block[];

  test('one ingest call loads a collection of five stories, unpublished', async () => {
    const report = await ingest(content, t.db, store);
    assert.deepEqual(report.collections, ['test-collection']);
    assert.equal(report.stories.length, 5);
    assert.equal(report.people, 2);

    const stories = (await t.db.select('stories')).sort((a, b) => Number(a.sort_order) - Number(b.sort_order));
    assert.deepEqual(stories.map((s) => s.slug), [1, 2, 3, 4, 5].map((n) => `test-story-${n}`));
    assert.deepEqual(stories.map((s) => s.is_free), [true, false, false, false, false], 'the first story of a collection is free');
    assert.ok(stories.every((s) => s.is_published === false && Number(s.reading_minutes) >= 1));

    const blocks = await blocksOf('test-story-1');
    assert.deepEqual(blocks.map((b) => b.type), ['paragraph', 'paragraph', 'image', 'heading', 'paragraph', 'quote', 'paragraph', 'paragraph', 'paragraph']);
    assert.deepEqual(blocks.map((b) => b.id), [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `b${n}`));
    const image = blocks[2]!;
    assert.match(image.image_key!, /^public\/stories\/test-story-1\/figure\.[0-9a-f]{12}\.jpg$/);
    assert.equal(image.width, 1200);
    assert.equal(image.is_illustration, true);

    assert.equal((await t.db.select('content_sources', { item_type: 'story' })).length, 10);
    const [short] = await t.db.select('shorts', { slug: 'test-short-1' });
    assert.equal(short!.story_id, stories[0]!.id, 'a Short can point at a story ingested in the same run');
    assert.equal((await asAnon('select * from stories_list')).length, 0);
    assert.equal((await asAnon('select * from story_bodies')).length, 0, 'unpublished text is not readable');
  });

  test('running it twice changes nothing', async () => {
    const before = await blocksOf('test-story-1');
    const report = await ingest(content, t.db, store);
    assert.equal(report.uploaded.length, 0);
    assert.deepEqual(await blocksOf('test-story-1'), before);
    assert.equal((await t.db.select('stories')).length, 5);
    assert.equal((await t.db.select('content_sources', { item_type: 'story' })).length, 10);
  });

  test('editing a paragraph keeps its id, and a new paragraph gets a new one', async () => {
    await edit(2, (text) => text.replace('More filler.', 'More filler, edited.').replace('## A heading', 'A brand new paragraph.\n\n## A heading'));
    await ingest(content, t.db, store);
    const blocks = await blocksOf('test-story-2');
    const edited = blocks.find((b) => b.text?.startsWith('More filler, edited.'))!;
    const added = blocks.find((b) => b.text === 'A brand new paragraph.')!;
    // Story 2 has no image, so its blocks were b1..b8 and "More filler." was b6.
    assert.equal(edited.id, 'b6');
    assert.equal(added.id, 'b9');
    assert.equal(new Set(blocks.map((b) => b.id)).size, blocks.length);
  });

  test('a collection cannot be published before one of its stories, and a story needs two sources', async () => {
    await assert.rejects(setPublished(t.db, 'test-collection', true), /publish at least one of its stories first/);
    await t.pool.query(
      "delete from content_sources where item_type = 'story' and item_id = (select id from stories where slug = 'test-story-5') and sort_order = 1",
    );
    await assert.rejects(setPublished(t.db, 'test-story-5', true), /has 1 source\(s\) and needs at least 2/);
    await ingest(content, t.db, store);
  });

  test('published stories are readable by anyone in one read, with text, tags, sources and the Short', async () => {
    for (const n of [1, 2, 3]) await setPublished(t.db, `test-story-${n}`, true);
    await setPublished(t.db, 'test-collection', true);
    await setPublished(t.db, 'test-short-1', true);

    const [collection] = await asAnon<{ slug: string; story_count: number; pillar_name: string; cover_credit: string }>('select * from collections_list');
    assert.equal(collection!.story_count, 3, 'only published stories are counted');
    assert.equal(collection!.pillar_name, 'African history');
    assert.match(collection!.cover_credit, /^Illustration/);

    const list = await asAnon<{ slug: string }>('select * from stories_list order by sort_order');
    assert.deepEqual(list.map((s) => s.slug), ['test-story-1', 'test-story-2', 'test-story-3']);
    assert.ok(!('blocks' in list[0]!), 'listings carry no story text');

    const [page] = await asAnon<{
      blocks: Block[];
      tags: { type: string; slug: string; name: string }[];
      sources: { title: string }[];
      short: { slug: string; poster_key: string } | null;
      collection_slug: string;
    }>("select * from story_page where slug = 'test-story-1'");
    assert.equal(page!.blocks.length, 9);
    assert.equal(page!.sources.length, 2);
    assert.equal(page!.short!.slug, 'test-short-1');
    assert.equal(page!.collection_slug, 'test-collection');
    // The person tag is hidden until that person is published.
    assert.deepEqual(page!.tags.map((tag) => `${tag.type}:${tag.slug}`), ['country:NG', 'era:medieval']);
    await setPublished(t.db, 'person:test-person', true);
    const [again] = await asAnon<{ tags: { type: string; name: string }[] }>("select tags from story_page where slug = 'test-story-1'");
    assert.ok(again!.tags.some((tag) => tag.type === 'person' && tag.name === 'Test Person'));

    assert.equal((await asAnon('select * from story_bodies')).length, 3);
    await assert.rejects(asAnon("update story_bodies set blocks = '[]'"), /permission denied/);
  });

  test('a story about a living person is refused without the legal read flag, and cannot be published without the legal read', async () => {
    await edit(4, (text) => text.replace('people: []', 'people: [test-living-person]'));
    await assert.rejects(ingest(content, t.db, store), (error: unknown) => {
      assert.ok(error instanceof ContentError);
      assert.match(error.problems.join('\n'), /test-story-4\.md: "test-living-person" is a living person, so this story needs a legal read/);
      return true;
    });
    await edit(4, (text) => text.replace('review:', 'needs_legal_review: true\nreview:'));
    await ingest(content, t.db, store);
    await assert.rejects(setPublished(t.db, 'test-story-4', true), /needs a legal read first/);

    // Even if the flag is cleared by hand, the database still refuses.
    await t.pool.query("update stories set needs_legal_review = false where slug = 'test-story-4'");
    await assert.rejects(setPublished(t.db, 'test-story-4', true), /about a living person and needs a legal read first/);
    await t.pool.query("update stories set legal_reviewed_at = '2026-12-29' where slug = 'test-story-4'");
    await setPublished(t.db, 'test-story-4', true);
  });

  test('bad story files are refused before anything is written', async () => {
    const bad = join(work, 'bad');
    const badMedia = new FolderStore(join(work, 'bad-media'));
    await makeFixtureContent(bad, { stories: true });
    const dir = join(bad, 'collections', 'test-collection');
    const change = async (n: number, f: (text: string) => string) =>
      writeFile(join(dir, `test-story-${n}.md`), f(await readFile(join(dir, `test-story-${n}.md`), 'utf8')));
    await change(1, (text) => text.replace('kind: illustration', 'kind: photo'));
    await change(2, (text) => text.replace(/  - title: Test source B[\s\S]*?Test Press\n/, ''));
    await change(3, (text) => text.replace('reviewed_by: Test Fixture', "reviewed_by: ''"));
    await change(5, (text) => text.replace('countries: [NG]', 'countries: [ZZ]') + '\n![](missing.jpg)\n');
    await writeFile(join(dir, 'stray-story.md'), '---\ntitle: Stray\n---\n\nText.\n');
    const before = (await t.db.select('stories')).map((s) => `${s.slug}:${s.title}`).sort();

    await assert.rejects(ingest(bad, t.db, badMedia), (error: unknown) => {
      assert.ok(error instanceof ContentError);
      const text = error.problems.join('\n');
      assert.match(text, /test-story-1\.md: images\.0\.credit: a photo needs a credit with its source and licence/);
      assert.match(text, /test-story-2\.md: sources: every story needs at least two sources/);
      assert.match(text, /test-story-3\.md: review\.reviewed_by: name the person who reviewed this/);
      assert.match(text, /test-story-5\.md: image "missing\.jpg" is used in the story but not described/);
      assert.match(text, /stray-story\.md: this story is not in the "stories" list/);
      return true;
    });
    assert.deepEqual((await t.db.select('stories')).map((s) => `${s.slug}:${s.title}`).sort(), before);
  });
});
