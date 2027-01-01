import type { ContentDb, Row } from './db.ts';
import { check } from './check.ts';

/** What must be published before release (section 9 of the brief). An app can pass its own numbers. */
export const LAUNCH_TARGETS = { stories: 60, shorts: 30, proverbs: 90, phrases: 90, people: 30, facts: 90, scheduledDays: 90 };
export type LaunchTargets = typeof LAUNCH_TARGETS;

export type LaunchLine = { name: string; have: number; need: number; ok: boolean };
export type LaunchReport = { lines: LaunchLine[]; problems: string[]; ready: boolean };

// Words that mark an item as a stand-in, not real content.
const STAND_IN = /\b(placeholder|lorem ipsum|not real|not a real|test (story|short|proverb|phrase|fact|person|collection|people)|tbd|todo)\b/i;
const TEXT_COLUMNS = ['title', 'name', 'summary', 'description', 'text', 'original_text', 'translation', 'literal_translation', 'meaning'];

/** Says yes or no to "is three months of real content loaded?", and why not. */
export async function launchReadiness(db: ContentDb, today = new Date(), targets: LaunchTargets = LAUNCH_TARGETS): Promise<LaunchReport> {
  const live = async (table: string, also: (row: Row) => boolean = () => true) => (await db.select(table)).filter((r) => r.is_published && also(r));
  const tables: [string, keyof LaunchTargets, Row[]][] = [
    ['Stories', 'stories', await live('stories')],
    ['Shorts', 'shorts', await live('shorts')],
    ['Proverbs', 'proverbs', await live('proverbs')],
    ['Phrases', 'phrases', await live('phrases')],
    ['Great Africans', 'people', await live('people', (r) => Boolean(r.is_featured))],
    ['Facts', 'facts', await live('facts')],
  ];
  const lines: LaunchLine[] = tables.map(([name, key, rows]) => ({ name, have: rows.length, need: targets[key], ok: rows.length >= targets[key] }));

  // Days from today with a schedule row, counted until the first gap.
  const scheduled = new Set((await db.select('daily_schedule')).map((r) => String(r.date).slice(0, 10)));
  let days = 0;
  while (days < 400) {
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days)).toISOString().slice(0, 10);
    if (!scheduled.has(day)) break;
    days++;
  }
  lines.push({ name: 'Days scheduled from today, without a gap', have: days, need: targets.scheduledDays, ok: days >= targets.scheduledDays });

  const problems: string[] = [];
  for (const [name, , rows] of tables) {
    for (const row of rows) {
      const hit = TEXT_COLUMNS.find((column) => typeof row[column] === 'string' && STAND_IN.test(row[column] as string));
      if (hit) problems.push(`${name}: "${String(row.slug)}" is published but reads like a stand-in (${hit})`);
    }
  }
  problems.push(...(await check(db, today)).problems);
  return { lines, problems, ready: lines.every((l) => l.ok) && problems.length === 0 };
}
