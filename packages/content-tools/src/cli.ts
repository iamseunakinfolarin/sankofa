import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { check } from './check.ts';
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
    console.log(`Ingested ${report.shorts.length} Short(s): ${report.shorts.join(', ') || 'none'}`);
    console.log(`Taxonomy: ${report.pillars} pillar(s), ${report.countries} countr(ies), ${report.eras} era(s)`);
    console.log(`Media: ${report.uploaded.length} uploaded, ${report.alreadyStored.length} already stored`);
    console.log('New content is unpublished. Publish with: npm run content:publish -- <slug>');
  } else if (command === 'publish') {
    const target = args.find((a) => !a.startsWith('--'));
    if (!target) throw new ContentError(['Say what to publish, for example: npm run content:publish -- mansa-musa']);
    const undo = args.includes('--undo');
    const done = await setPublished(database(), target, !undo);
    console.log(`${undo ? 'Unpublished' : 'Published'} ${done.type} "${done.slug}"`);
  } else if (command === 'check') {
    const report = await check(database());
    console.log(report.problems.length ? `Problems (${report.problems.length}):` : 'No problems found.');
    for (const line of report.problems) console.log(`  ${line}`);
    console.log(`Unpublished items: ${report.unpublished.length}`);
    for (const line of report.unpublished) console.log(`  ${line}`);
    console.log(`Days without a schedule in the next 30: ${report.missingScheduleDays.length}`);
    if (report.problems.length > 0) process.exitCode = 1;
  } else {
    console.log('Commands: ingest <folder> | publish <slug> [--undo] | check');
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
