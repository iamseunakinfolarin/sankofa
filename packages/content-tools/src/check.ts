import type { ContentDb } from './db.ts';
import { CONTENT_TABLES, type ItemType } from './publish.ts';

const MIN_SOURCES: Partial<Record<ItemType, number>> = { story: 2, short: 1, fact: 1 };
const REQUIRED_MEDIA: Partial<Record<ItemType, string[]>> = {
  short: ['video_key', 'poster_key', 'captions_key'],
  phrase: ['audio_key', 'speaker_credit'],
};

export type CheckReport = {
  problems: string[];
  unpublished: string[];
  missingScheduleDays: string[];
};

/** Lists anything missing sources, reviewers, media or schedule days in the next 30 days. */
export async function check(db: ContentDb, today = new Date()): Promise<CheckReport> {
  const report: CheckReport = { problems: [], unpublished: [], missingScheduleDays: [] };
  const links = await db.select('content_sources');

  for (const [type, table] of Object.entries(CONTENT_TABLES) as [ItemType, string][]) {
    for (const row of await db.select(table)) {
      const name = `${type}:${String(row.slug)}`;
      if (!row.is_published) report.unpublished.push(name);
      if (!row.reviewed_by || !row.reviewed_at) report.problems.push(`${name}: no reviewer or review date`);
      const min = MIN_SOURCES[type] ?? 0;
      const count = links.filter((l) => l.item_type === type && l.item_id === row.id).length;
      if (count < min) report.problems.push(`${name}: has ${count} source(s), needs ${min}`);
      for (const column of REQUIRED_MEDIA[type] ?? []) {
        if (!row[column]) report.problems.push(`${name}: ${column} is missing`);
      }
      if (type === 'story' && row.needs_legal_review && !row.legal_reviewed_at) {
        report.problems.push(`${name}: waiting for a legal read`);
      }
    }
  }

  const scheduled = new Set((await db.select('daily_schedule')).map((r) => String(r.date).slice(0, 10)));
  for (let i = 0; i < 30; i++) {
    const day = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + i))
      .toISOString()
      .slice(0, 10);
    if (!scheduled.has(day)) report.missingScheduleDays.push(day);
  }
  return report;
}
