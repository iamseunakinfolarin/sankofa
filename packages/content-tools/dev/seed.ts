// Local preview only. Ingests three placeholder Shorts into a local Postgres and a
// media folder, and publishes them, so the app can be run without Supabase or R2.
// Never point this at a real project: the placeholder clips are not reviewed content.
//
//   tsx dev/seed.ts <postgres url of a database with the migrations applied> <work folder>
import pg from 'pg';
import { ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { makeFixtureContent } from '../test/fixtures.ts';
import { PgDb } from '../test/pgdb.ts';

async function main() {
  const [url, root] = process.argv.slice(2);
  if (!url || !root) throw new Error('usage: tsx dev/seed.ts <postgres url> <work folder>');
  if (!/@(127\.0\.0\.1|localhost)[:/]/.test(url)) throw new Error('dev/seed.ts only runs against a local database');
  const pool = new pg.Pool({ connectionString: url });
  const db = new PgDb(pool);
  await makeFixtureContent(`${root}/content`, { seconds: 12 });
  const started = Date.now();
  const report = await ingest(`${root}/content`, db, new FolderStore(`${root}/media`));
  console.log(`ingested ${report.shorts.length} Shorts in ${Date.now() - started} ms; ${report.uploaded.length} files stored`);
  for (const slug of report.shorts) await setPublished(db, slug, true);
  console.log('published', report.shorts.join(', '));
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
