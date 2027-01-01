import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';

// Nothing a reader can see may say it is unfinished.
const ROOTS = ['../engine/src', '../share-site/src', '../../apps/sankofa/src'];
const UNFINISHED = /coming before launch|coming later|not built yet|under construction|lorem ipsum|PlaceholderScreen|\bTODO\b|\bFIXME\b/i;

async function files(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await files(path)));
    else if (/\.(ts|tsx)$/.test(entry.name)) found.push(path);
  }
  return found;
}

test('no screen says it is unfinished', async () => {
  const hits: string[] = [];
  for (const root of ROOTS) {
    for (const file of await files(join(import.meta.dirname, '..', root))) {
      (await readFile(file, 'utf8')).split('\n').forEach((line, i) => {
        if (UNFINISHED.test(line)) hits.push(`${file}:${i + 1}: ${line.trim()}`);
      });
    }
  }
  assert.deepEqual(hits, []);
});
