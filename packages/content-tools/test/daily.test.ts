import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ContentError, ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { fontsCanDraw } from '../src/schemas.ts';
import { makeFixtureContent } from './fixtures.ts';
import { createTestDatabase } from './pgdb.ts';

const adminUrl = process.env.TEST_DATABASE_URL;

test('text outside the checked scripts is refused', () => {
  assert.equal(fontsCanDraw('Ẹ káàárọ̀. Ụtụtụ ọma. Ina kwana? ɓ ɗ ƙ ƴ ǹ ḿ Habari “leo” – ₦'), true);
  assert.equal(fontsCanDraw('ሰላም'), false);
  assert.equal(fontsCanDraw('مرحبا'), false);
});

describe('proverbs, phrases, people and facts', { skip: adminUrl ? false : 'TEST_DATABASE_URL is not set' }, () => {
  let t: Awaited<ReturnType<typeof createTestDatabase>>;
  let work: string;
  let content: string;
  let store: FolderStore;

  const edit = async (file: string, change: (value: any) => void) => {
    const path = join(content, file);
    const value = JSON.parse(await readFile(path, 'utf8'));
    change(value);
    await writeFile(path, JSON.stringify(value));
    return async () => writeFile(path, JSON.stringify(JSON.parse(await readFile(path, 'utf8'))));
  };
  const refused = async (pattern: RegExp) => {
    await assert.rejects(ingest(content, t.db, store), (error: unknown) => {
      assert.ok(error instanceof ContentError);
      assert.match(error.message, pattern);
      return true;
    });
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
    work = await mkdtemp(join(tmpdir(), 'ps-daily-'));
    content = join(work, 'content');
    store = new FolderStore(join(work, 'media'));
    await makeFixtureContent(content, { seconds: 1, stories: true, daily: true });
  });
  after(async () => {
    await t.drop();
    await rm(work, { recursive: true, force: true });
  });

  test('bad files are refused and nothing is written', async () => {
    const original = {
      phrase: await readFile(join(content, 'phrases/test-phrase-1.json'), 'utf8'),
      proverb: await readFile(join(content, 'proverbs/test-proverb-1.json'), 'utf8'),
      facts: await readFile(join(content, 'facts.json'), 'utf8'),
      people: await readFile(join(content, 'people.json'), 'utf8'),
    };
    const restore = async () => {
      await writeFile(join(content, 'phrases/test-phrase-1.json'), original.phrase);
      await writeFile(join(content, 'proverbs/test-proverb-1.json'), original.proverb);
      await writeFile(join(content, 'facts.json'), original.facts);
      await writeFile(join(content, 'people.json'), original.people);
    };
    // Every problem in the folder is reported at once.
    await edit('phrases/test-phrase-1.json', (p) => delete p.speaker_credit);
    await edit('proverbs/test-proverb-1.json', (p) => delete p.people_group);
    await edit('facts.json', (f) => (f[0].sources = []));
    await edit('people.json', (p) => delete p[0].portrait.credit);
    await refused(/people\.json: 0\.portrait\.credit: this is missing/);
    await refused(/facts\.json: 0\.sources: every fact needs at least one source/);
    await refused(/proverbs\/test-proverb-1\.json: people_group: this is missing/);
    await refused(/phrases\/test-phrase-1\.json: speaker_credit: this is missing/);
    await restore();

    await edit('people.json', (p) => {
      p[0].sources = [];
      p[0].is_living = true;
    });
    await refused(/a featured person needs at least one source[\s\S]*a profile of a living person needs a legal read/);
    await restore();

    await edit('phrases/test-phrase-1.json', (p) => (p.audio = 'missing.m4a'));
    await refused(/audio file "missing\.m4a" is missing/);
    await edit('phrases/test-phrase-1.json', (p) => {
      p.audio = 'test-phrase-1.m4a';
      p.language = 'xx';
      p.original_text = 'ሰላም';
    });
    await refused(/letters the app's fonts have not been checked for/);
    await edit('phrases/test-phrase-1.json', (p) => (p.original_text = 'Gbólóhùn ìdánwò 1'));
    await refused(/language "xx" is not in languages\.json/);
    await writeFile(join(content, 'phrases/test-phrase-1.json'), original.phrase);

    for (const table of ['proverbs', 'phrases', 'facts', 'people', 'languages']) {
      assert.equal((await t.db.select(table)).length, 0, table);
    }
  });

  test('everything is ingested, unpublished, and a second run changes nothing', async () => {
    const first = await ingest(content, t.db, store);
    assert.deepEqual(first.proverbs, ['test-proverb-1', 'test-proverb-2', 'test-proverb-3']);
    assert.deepEqual(first.phrases, ['test-phrase-1', 'test-phrase-2', 'test-phrase-3']);
    assert.deepEqual(first.facts, ['test-fact-1', 'test-fact-2', 'test-fact-3']);
    assert.equal(first.languages, 3);

    const phrase = (await t.db.select('phrases', { slug: 'test-phrase-1' }))[0]!;
    assert.match(String(phrase.audio_key), /^paid\/phrases\/test-phrase-1\/audio\.[0-9a-f]{12}\.m4a$/);
    assert.ok(Number(phrase.audio_ms) > 1300 && Number(phrase.audio_ms) < 1800, String(phrase.audio_ms));
    assert.equal(phrase.is_published, false);
    const person = (await t.db.select('people', { slug: 'test-person' }))[0]!;
    assert.match(String(person.portrait_key), /^public\/people\/test-person\/portrait\.[0-9a-f]{12}\.jpg$/);
    assert.equal(person.is_featured, true);

    const count = async () => (await t.pool.query('select (select count(*) from content_sources) + (select count(*) from content_tags) + (select count(*) from sources) as n')).rows[0].n;
    const before = await count();
    const second = await ingest(content, t.db, store);
    assert.equal(second.uploaded.length, 0);
    assert.equal(await count(), before);
    assert.deepEqual(await asAnon('select slug from proverbs_list union all select slug from phrases_list union all select slug from facts_list union all select slug from people_list'), []);
  });

  test('the database enforces the publishing rules', async () => {
    // A phrase with no speaker credit, a proverb with no people credit.
    await t.db.update('phrases', { slug: 'test-phrase-3' }, { speaker_credit: null });
    await assert.rejects(setPublished(t.db, 'phrase:test-phrase-3', true), /speaker_credit is missing/);
    await t.db.update('phrases', { slug: 'test-phrase-3' }, { speaker_credit: 'A test tone, not a voice' });
    await t.db.update('proverbs', { slug: 'test-proverb-3' }, { people_group: ' ' });
    await assert.rejects(setPublished(t.db, 'proverb:test-proverb-3', true), /people_group is missing/);
    await t.db.update('proverbs', { slug: 'test-proverb-3' }, { people_group: 'Test people 3' });

    // A featured person: needs a source, a portrait credit, and a legal read when living.
    const personId = String((await t.db.select('people', { slug: 'test-person' }))[0]!.id);
    await t.db.update('people', { slug: 'test-person' }, { portrait_credit: null });
    await assert.rejects(setPublished(t.db, 'person:test-person', true), /portrait needs a credit/);
    await t.db.update('people', { slug: 'test-person' }, { portrait_credit: 'Illustration', is_living: true });
    await assert.rejects(setPublished(t.db, 'person:test-person', true), /living person needs a legal read/);
    await t.db.update('people', { slug: 'test-person' }, { is_living: false });
    await setPublished(t.db, 'person:test-person', true);
    await assert.rejects(t.db.remove('content_sources', { item_type: 'person', item_id: personId }), /needs at least 1 source/);

    // A person who is only named in stories needs no source.
    await t.db.update('people', { slug: 'test-living-person' }, { needs_legal_review: false });
    await setPublished(t.db, 'person:test-living-person', true);
    await assert.rejects(t.db.update('people', { slug: 'test-living-person' }, { is_featured: true }), /needs at least 1/);
  });

  test('an app user reads each screen in one request', async () => {
    for (const n of [1, 2, 3, 4, 5]) await setPublished(t.db, `story:test-story-${n}`, true);
    await setPublished(t.db, 'collection:test-collection', true);
    await setPublished(t.db, 'short:test-short-1', true);
    for (const n of [1, 2]) {
      await setPublished(t.db, `proverb:test-proverb-${n}`, true);
      await setPublished(t.db, `phrase:test-phrase-${n}`, true);
      await setPublished(t.db, `fact:test-fact-${n}`, true);
    }

    const proverbs = await asAnon('select * from proverbs_list order by slug');
    assert.deepEqual(proverbs.map((p) => [p.slug, p.language_name, p.people_group, p.audio_key]), [
      ['test-proverb-1', 'Yoruba', 'Test people 1', null],
      ['test-proverb-2', 'Igbo', 'Test people 2', null],
    ]);
    const phrases = await asAnon("select * from phrases_list where language_code = 'ig'");
    assert.equal(phrases.length, 1);
    assert.equal(phrases[0].speaker_credit, 'A test tone, not a voice');
    assert.ok(phrases[0].audio_key && phrases[0].audio_ms);

    const facts = await asAnon('select * from facts_list order by slug');
    assert.deepEqual(facts.map((f) => [f.slug, f.story_slug, f.sources.length]), [['test-fact-1', 'test-story-1', 1], ['test-fact-2', null, 1]]);

    // Only featured people are in the library; any published person has a page.
    assert.deepEqual((await asAnon('select slug from people_list')).map((p) => p.slug), ['test-person']);
    const [page] = await asAnon("select * from person_page where slug = 'test-person'");
    assert.equal(page.country_name, 'Nigeria');
    assert.match(page.profile, /placeholder profile/);
    assert.deepEqual(page.stories.map((s: { slug: string }) => s.slug), ['test-story-1']);
    assert.deepEqual(page.shorts.map((s: { slug: string }) => s.slug), ['test-short-1']);
    assert.equal(page.sources.length, 1);
    assert.equal((await asAnon("select 1 from person_page where slug = 'test-living-person'")).length, 1);

    // The story lists its proverb; an unpublished proverb would not appear.
    const [story] = await asAnon("select proverbs from story_page where slug = 'test-story-1'");
    assert.deepEqual(story.proverbs.map((p: { slug: string }) => p.slug), ['test-proverb-1']);
    await setPublished(t.db, 'proverb:test-proverb-1', false);
    assert.deepEqual((await asAnon("select proverbs from story_page where slug = 'test-story-1'"))[0].proverbs, []);
  });
});
