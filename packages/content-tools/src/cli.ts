import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { check } from './check.ts';
import { launchReadiness } from './launch.ts';
import { SupabaseDb } from './db.ts';
import { ContentError, ingest } from './ingest.ts';
import { R2Store } from './media.ts';
import { setPublished } from './publish.ts';

function repoRoot(): string {
  let dir = process.cwd();
  while (!existsSync(join(dir, 'pnpm-workspace.yaml'))) {
    const parent = dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
  return dir;
}

function env(names: string[]): Record<string, string> {
  const missing = names.filter((n) => !process.env[n]);
  if (missing.length > 0) {
    throw new ContentError([`Missing settings: ${missing.join(', ')}. Put them in .env.local at the top of the repo (see .env.example).`]);
  }
  return Object.fromEntries(names.map((n) => [n, process.env[n]!]));
}

function database(): SupabaseDb {
  const e = env(['SUPABASE_URL', 'SUPABASE_SECRET_KEY']);
  return new SupabaseDb(e.SUPABASE_URL!, e.SUPABASE_SECRET_KEY!);
}

function storage(): R2Store {
  const e = env(['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET']);
  return new R2Store(e.R2_BUCKET!, {
    accountId: e.R2_ACCOUNT_ID!,
    accessKeyId: e.R2_ACCESS_KEY_ID!,
    secretAccessKey: e.R2_SECRET_ACCESS_KEY!,
  });
}

async function main(): Promise<void> {
  const root = repoRoot();
  const envFile = join(root, '.env.local');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  // pnpm runs this from the package folder; paths on the command line are relative to where the user typed it.
  const from = process.env.INIT_CWD ?? process.cwd();
  const [command, ...args] = process.argv.slice(2);

  if (command === 'ingest') {
    const folder = args[0];
    if (!folder) throw new ContentError(['Say which folder to ingest, for example: npm run content:ingest -- apps/sankofa/content']);
    const report = await ingest(resolve(from, folder), database(), storage());
    console.log(`Collections (${report.collections.length}): ${report.collections.join(', ') || 'none'}`);
    console.log(`Stories (${report.stories.length}): ${report.stories.join(', ') || 'none'}`);
    console.log(`Shorts (${report.shorts.length}): ${report.shorts.join(', ') || 'none'}`);
    console.log(`Proverbs (${report.proverbs.length}): ${report.proverbs.join(', ') || 'none'}`);
    console.log(`Phrases (${report.phrases.length}): ${report.phrases.join(', ') || 'none'}`);
    console.log(`Facts (${report.facts.length}): ${report.facts.join(', ') || 'none'}`);
    console.log(`Schedule: ${report.scheduledDays.length} day(s)`);
    console.log(`Also: ${report.pillars} pillar(s), ${report.countries} countries, ${report.eras} era(s), ${report.people} people, ${report.languages} language(s)`);
    console.log(`Media: ${report.uploaded.length} uploaded, ${report.alreadyStored.length} already stored`);
    console.log('New content is unpublished. Publish with: npm run content:publish -- <slug>');
  } else if (command === 'publish') {
    const targets = args.filter((a) => !a.startsWith('--'));
    if (targets.length === 0) throw new ContentError(['Say what to publish, for example: npm run content:publish -- mansa-musa']);
    const undo = args.includes('--undo');
    const db = database();
    // Several items can be named at once; they are handled in the order given.
    for (const target of targets) {
      const done = await setPublished(db, target, !undo);
      console.log(`${undo ? 'Unpublished' : 'Published'} ${done.type} "${done.slug}"`);
    }
  } else if (command === 'check') {
    const report = await check(database());
    console.log(report.problems.length ? `Problems (${report.problems.length}):` : 'No problems found.');
    for (const line of report.problems) console.log(`  ${line}`);
    console.log(`Unpublished items: ${report.unpublished.length}`);
    for (const line of report.unpublished) console.log(`  ${line}`);
    console.log(`Days without a schedule in the next 30: ${report.missingScheduleDays.length}`);
    if (report.problems.length > 0) process.exitCode = 1;
  } else if (command === 'launch') {
    const report = await launchReadiness(database());
    for (const line of report.lines) console.log(`${line.ok ? 'yes' : 'NO '}  ${line.name}: ${line.have} of ${line.need}`);
    console.log(report.problems.length ? `Problems (${report.problems.length}):` : 'No problems found.');
    for (const line of report.problems) console.log(`  ${line}`);
    console.log(report.ready ? 'Ready: three months of content is loaded.' : 'Not ready for release yet.');
    if (!report.ready) process.exitCode = 1;
  } else if (command === 'growth') {
    const db = database();
    const table = (rows: Record<string, unknown>[], columns: string[]) => {
      if (rows.length === 0) return console.log('  nothing recorded yet');
      const width = columns.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c] ?? '').length)));
      const line = (cells: string[]) => console.log('  ' + cells.map((cell, i) => cell.padEnd(width[i]!)).join('  '));
      line(columns);
      for (const row of rows) line(columns.map((c) => String(row[c] ?? '')));
    };
    console.log('By source and campaign (readers aged 13 and over; children are never counted):');
    const bySource = (await db.select('growth_report')).sort((a, b) => Number(b.installs) - Number(a.installs) || Number(b.link_opened) - Number(a.link_opened));
    table(bySource, ['source', 'campaign', 'link_opened', 'installs', 'first_story_read', 'day7_return', 'trial_started', 'subscribed']);
    console.log('By week:');
    const byWeek = (await db.select('growth_weekly')).sort((a, b) => String(b.week).localeCompare(String(a.week))).slice(0, 12);
    table(byWeek, ['week', 'link_opened', 'new_readers', 'first_story_read', 'trial_started', 'subscribed']);
  } else {
    console.log('Commands: ingest <folder> | publish <slug> [more slugs] [--undo] | check | launch | growth');
    process.exitCode = 1;
  }
}

main().catch((error: unknown) => {
  if (error instanceof ContentError) {
    console.error(error.problems.join('\n'));
  } else {
    console.error(error instanceof Error ? error.message : error);
  }
  process.exitCode = 1;
});
