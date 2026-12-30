import { parse as parseYaml } from 'yaml';

/** One piece of a story, as written by the author (before ids and media keys). */
export type DraftBlock =
  | { type: 'heading' | 'paragraph' | 'quote'; text: string }
  | { type: 'image'; file: string };

export type StoredBlock = { id: string; type: string; [key: string]: unknown };

/**
 * Splits a story file into its header and its blocks.
 *
 * The file starts with a header between two "---" lines, then the story:
 * paragraphs separated by blank lines, "## " for a heading, "> " for a quote,
 * and "![](file.jpg)" on its own for an image listed in the header.
 * Inside text, *italic* and **bold** are kept as written; the app draws them.
 */
export function parseStoryFile(text: string): { header: unknown; blocks: DraftBlock[]; problems: string[] } {
  const problems: string[] = [];
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text.replace(/^\uFEFF/, ''));
  if (!match) {
    return { header: null, blocks: [], problems: ['the file must start with a header between two "---" lines'] };
  }
  let header: unknown = null;
  try {
    header = parseYaml(match[1]!);
  } catch (error) {
    problems.push(`the header is not valid: ${(error as Error).message.split('\n')[0]}`);
  }

  const blocks: DraftBlock[] = [];
  for (const chunk of match[2]!.split(/\r?\n\s*\r?\n/)) {
    const lines = chunk.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (lines.length === 0) continue;
    const joined = lines.join(' ');
    const image = /^!\[[^\]]*\]\(([^)\s]+)\)$/.exec(joined);
    if (image) {
      blocks.push({ type: 'image', file: image[1]! });
    } else if (/^#\s/.test(joined)) {
      problems.push(`"${joined.slice(0, 40)}": the title goes in the header; use "## " for headings inside the story`);
    } else if (/^#{2,}\s/.test(joined)) {
      blocks.push({ type: 'heading', text: joined.replace(/^#+\s+/, '') });
    } else if (lines.every((line) => line.startsWith('>'))) {
      blocks.push({ type: 'quote', text: lines.map((line) => line.replace(/^>\s?/, '')).join(' ') });
    } else if (/<[a-z][^>]*>/i.test(joined)) {
      problems.push(`"${joined.slice(0, 40)}": HTML is not supported in stories`);
    } else {
      blocks.push({ type: 'paragraph', text: joined });
    }
  }
  if (!blocks.some((block) => block.type === 'paragraph')) problems.push('the story has no text');
  return { header, blocks, problems };
}

/** Minutes to read, at about 220 words a minute. */
export function readingMinutes(blocks: DraftBlock[]): number {
  const words = blocks.reduce((n, block) => n + ('text' in block ? block.text.split(/\s+/).filter(Boolean).length : 0), 0);
  return Math.max(1, Math.ceil(words / 220));
}

const signature = (block: { type: string; [key: string]: unknown }) =>
  `${block.type}|${String(block.text ?? block.image_key ?? '')}`;

const words = (block: { [key: string]: unknown }) => new Set(String(block.text ?? '').toLowerCase().split(/\W+/).filter(Boolean));

/** How many words two blocks share, as a share of all their words. */
function likeness(a: { [key: string]: unknown }, b: { [key: string]: unknown }): number {
  const [x, y] = [words(a), words(b)];
  const shared = [...x].filter((word) => y.has(word)).length;
  return shared / Math.max(1, x.size + y.size - shared);
}

/**
 * Gives every block an id, keeping the ids the story already has.
 *
 * Saved quotes and reading positions point at block ids, so an edit must not
 * renumber the story. A block whose text is unchanged keeps its id wherever it
 * moves. An edited block keeps its id when it still sits next to the same
 * neighbour as before (the block above it or the block below it).
 * Anything else is new and gets a number never used in this story.
 */
export function assignBlockIds(
  blocks: Omit<StoredBlock, 'id'>[],
  previous: StoredBlock[],
  nextNumber: number,
): { blocks: StoredBlock[]; nextNumber: number } {
  const unused = new Map<string, string[]>();
  for (const old of previous) {
    const key = signature(old);
    unused.set(key, [...(unused.get(key) ?? []), old.id]);
  }
  const ids: (string | null)[] = blocks.map((block) => unused.get(signature(block as StoredBlock))?.shift() ?? null);

  const free = new Set(previous.map((old) => old.id));
  for (const id of ids) if (id) free.delete(id);
  const indexOf = new Map(previous.map((old, i) => [old.id, i]));

  // Each pass lets the unmatched blocks claim the old block that used to sit beside their
  // neighbour. When two blocks claim the same one (an insertion next to an edit), the block
  // whose words are closest to the old text wins. Repeat, so a run of edited blocks resolves.
  for (let changed = true; changed; ) {
    changed = false;
    const claims = new Map<string, number[]>();
    const claim = (i: number, old: StoredBlock | undefined) => {
      if (!old || !free.has(old.id) || old.type !== blocks[i]!.type) return;
      const list = claims.get(old.id) ?? [];
      if (!list.includes(i)) claims.set(old.id, [...list, i]);
    };
    for (let i = 0; i < blocks.length; i++) {
      if (ids[i]) continue;
      if (i === 0) claim(i, previous[0]);
      else if (ids[i - 1]) claim(i, previous[indexOf.get(ids[i - 1]!)! + 1]);
      if (i === blocks.length - 1) claim(i, previous.at(-1));
      else if (ids[i + 1]) claim(i, previous[indexOf.get(ids[i + 1]!)! - 1]);
    }
    for (const [oldId, claimants] of claims) {
      const old = previous[indexOf.get(oldId)!]!;
      const best = claimants.filter((i) => !ids[i]).sort((a, b) => likeness(blocks[b]!, old) - likeness(blocks[a]!, old))[0];
      if (best === undefined) continue;
      ids[best] = oldId;
      free.delete(oldId);
      changed = true;
    }
  }
  for (let i = 0; i < blocks.length; i++) ids[i] ??= `b${nextNumber++}`;
  return { blocks: blocks.map((block, i) => ({ ...block, id: ids[i]! }) as StoredBlock), nextNumber };
}
