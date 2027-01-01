// Builds a local database holding the placeholder content, published, plus two test readers.
// For trying accounts on one machine with PostgREST in front of it; see docs/local-accounts.md.
//
//   tsx dev/local-backend.ts <postgres admin url> <database name> <media folder>
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { readFile, readdir } from 'node:fs/promises';
import { ingest } from '../src/ingest.ts';
import { FolderStore } from '../src/media.ts';
import { setPublished } from '../src/publish.ts';
import { makeFixtureContent } from '../test/fixtures.ts';
import { PgDb } from '../test/pgdb.ts';

export const TEST_READERS = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];

async function main() {
  const [adminUrl, name, media] = process.argv.slice(2);
  if (!adminUrl || !name || !media) throw new Error('usage: tsx dev/local-backend.ts <postgres admin url> <database name> <media folder>');
  if (!/^[a-z_]+$/.test(name)) throw new Error('the database name may hold only lower-case letters and underscores');
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  await admin.query(`drop database if exists ${name} with (force)`);
  await admin.query(`create database ${name}`);
  await admin.end();

  const url = new URL(adminUrl);
  url.pathname = `/${name}`;
  const pool = new pg.Pool({ connectionString: url.toString() });
  const migrations = join(import.meta.dirname, '../../engine/supabase/migrations');
  await pool.query(await readFile(join(import.meta.dirname, '../test/supabase-standin.sql'), 'utf8'));
  for (const file of (await readdir(migrations)).sort()) await pool.query(await readFile(join(migrations, file), 'utf8'));

  const work = await mkdtemp(join(tmpdir(), 'ps-local-'));
  try {
    const db = new PgDb(pool);
    await makeFixtureContent(work, { seconds: 12, stories: true, daily: true, schedule: true });
    const report = await ingest(work, db, new FolderStore(media));
    for (const slug of report.stories) await setPublished(db, `story:${slug}`, true);
    for (const slug of report.collections) await setPublished(db, `collection:${slug}`, true);
    for (const slug of report.shorts) await setPublished(db, `short:${slug}`, true);
    await setPublished(db, 'person:test-person', true);
    for (const slug of report.proverbs) await setPublished(db, `proverb:${slug}`, true);
    for (const slug of report.phrases) await setPublished(db, `phrase:${slug}`, true);
    for (const slug of report.facts.filter((f) => f !== 'test-fact-draft')) await setPublished(db, `fact:${slug}`, true);
    // Two more Shorts, copies of the first, so the free daily limit can be reached.
    await pool.query('set session_replication_role = replica');
    await pool.query(`insert into public.shorts (slug, story_id, pillar_id, title, description, is_dramatized, duration_ms, video_key, poster_key, captions_key, sort_order, reviewed_by, reviewed_at, is_published, published_at)
      select 'test-short-' || n, null, pillar_id, 'Test Short ' || n, description, is_dramatized, duration_ms, video_key, poster_key, captions_key, 10 + n, reviewed_by, reviewed_at, true, now()
      from public.shorts, generate_series(4, 5) n where slug = 'test-short-1'`);
    await pool.query('set session_replication_role = origin');
    for (const id of TEST_READERS) {
      await pool.query('insert into auth.users (id) values ($1)', [id]);
      await pool.query("insert into public.profiles (user_id, age_band) values ($1, '13_plus')", [id]);
    }
    console.log(`local database ${name} is ready; media in ${media}`);
  } finally {
    await pool.end();
    await rm(work, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
