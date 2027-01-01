// Builds the static files for the web demo: three placeholder Shorts, five placeholder stories and a few placeholder proverbs, phrases, facts and one person run through the
// real ingest and publish steps, then written out as files a plain web host can serve.
//
//   demo-site/rest/v1/<view>        what the app would read from Supabase, one file per view
//   demo-site/media/...             what the app would load from the media domain
//
//   tsx dev/build-demo-site.ts <postgres url of a local server>
//
// The output is committed, so the demo deploys anywhere without a database or ffmpeg.
// The clips and stories are test material, not content.
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { makeFixtureContent } from '../test/fixtures.ts';
import { createTestDatabase } from '../test/pgdb.ts';

async function main() {
  const adminUrl = process.argv[2];
  if (!adminUrl) throw new Error('usage: tsx dev/build-demo-site.ts <postgres url>');
  const out = join(import.meta.dirname, 'demo-site');
  const work = await mkdtemp(join(tmpdir(), 'ps-demo-'));
  const t = await createTestDatabase(adminUrl);
  try {
    await rm(out, { recursive: true, force: true });
    await makeFixtureContent(work, { seconds: 12, stories: true, daily: true, schedule: true });
    const report = await ingest(work, t.db, new FolderStore(join(out, 'media')));
    // Stories before their collection: a collection cannot be published while it is empty.
    for (const slug of report.stories) await setPublished(t.db, `story:${slug}`, true);
    for (const slug of report.collections) await setPublished(t.db, `collection:${slug}`, true);
    for (const slug of report.shorts) await setPublished(t.db, `short:${slug}`, true);
    await setPublished(t.db, 'person:test-person', true);
    for (const slug of report.proverbs) await setPublished(t.db, `proverb:${slug}`, true);
    for (const slug of report.phrases) await setPublished(t.db, `phrase:${slug}`, true);
    // The placeholder week names one fact that stays a draft, to show the fallback.
    for (const slug of report.facts.filter((f) => f !== 'test-fact-draft')) await setPublished(t.db, `fact:${slug}`, true);

    // The demo shows everything, so the views are read as a subscriber would see them.
    // (The views themselves only ever contain published items.)
    await mkdir(join(out, 'rest/v1'), { recursive: true });
    const client = await t.pool.connect();
    await client.query('begin; set local role service_role');
    const counts: string[] = [];
    const views = ['shorts_feed', 'collections_list', 'stories_list', 'stories_catalog', 'story_page', 'proverbs_list', 'phrases_list', 'facts_list', 'people_list', 'person_page'];
    for (const view of views) {
      const { rows } = await client.query(`select * from ${view} order by slug`);
      for (const row of rows) if ('is_locked' in row) row.is_locked = false;
      await writeFile(join(out, 'rest/v1', view), JSON.stringify(rows, null, 2) + '\n');
      counts.push(`${view} ${rows.length}`);
    }
    for (const [view, order] of [['explore_index', 'kind, slug'], ['explore_items', 'tag_kind, tag_slug, item_type, item_slug']]) {
      const { rows } = await client.query(`select * from ${view} order by ${order}`);
      await writeFile(join(out, 'rest/v1', view!), JSON.stringify(rows, null, 2) + '\n');
      counts.push(`${view} ${rows.length}`);
    }
    await client.query('rollback');
    client.release();

    // The real view covers yesterday to tomorrow, and a reader cannot see the schedule beyond that.
    // A static site cannot move with the clock, so the demo carries each day's picks for the year
    // ahead, worked out here as the owner. The picks still come only from published items.
    const today = await t.pool.query(
      `select d::date::text as date, public.daily_cards(d::date) as cards
       from generate_series(date '2026-12-25', date '2027-12-31', interval '1 day') d order by 1`,
    );
    await writeFile(join(out, 'rest/v1', 'today_cards'), JSON.stringify(today.rows) + '\n');
    counts.push(`today_cards ${today.rows.length}`);
    console.log(`demo site written to ${out}: ${counts.join(', ')}; ${report.uploaded.length} media files`);
  } finally {
    await t.drop();
    await rm(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
