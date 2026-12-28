// Builds the static files for the web demo: three placeholder Shorts run through the
// real ingest and publish steps, then written out as files a plain web host can serve.
//
//   demo-site/rest/v1/shorts_feed   what the app would read from Supabase
//   demo-site/media/...             what the app would load from the media domain
//
//   tsx dev/build-demo-site.ts <postgres url of a local server>
//
// The output is committed, so the demo deploys anywhere without a database or ffmpeg.
// The clips are test cards, not content.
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
    await makeFixtureContent(work, { seconds: 12 });
    const report = await ingest(work, t.db, new FolderStore(join(out, 'media')));
    for (const slug of report.shorts) await setPublished(t.db, slug, true);

    // Read the feed the way the app does: as the anonymous role, through the view.
    const client = await t.pool.connect();
    await client.query('begin; set local role anon');
    const feed = await client.query('select * from shorts_feed order by sort_order asc, published_at desc');
    await client.query('rollback');
    client.release();

    await mkdir(join(out, 'rest/v1'), { recursive: true });
    await writeFile(join(out, 'rest/v1/shorts_feed'), JSON.stringify(feed.rows, null, 2) + '\n');
    console.log(`demo site written to ${out}: ${feed.rows.length} Shorts, ${report.uploaded.length} media files`);
  } finally {
    await t.drop();
    await rm(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
