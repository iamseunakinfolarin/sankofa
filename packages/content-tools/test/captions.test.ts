import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activeCue, parseCaptions } from '@prime-sphere/engine/captions';

const good = {
  version: 1,
  language: 'en',
  cues: [
    { start_ms: 0, end_ms: 1000, text: 'One' },
    { start_ms: 1200, end_ms: 2000, text: 'Two' },
  ],
};

test('parseCaptions accepts a valid file and rejects bad ones', () => {
  assert.equal(parseCaptions(good).cues.length, 2);
  assert.throws(() => parseCaptions({ ...good, version: 2 }), /version/);
  assert.throws(() => parseCaptions({ ...good, cues: [] }), /non-empty/);
  assert.throws(() => parseCaptions({ ...good, cues: [{ start_ms: 500, end_ms: 400, text: 'x' }] }), /end after it starts/);
  assert.throws(
    () => parseCaptions({ ...good, cues: [good.cues[0], { start_ms: 900, end_ms: 1500, text: 'x' }] }),
    /starts before/,
  );
});

test('activeCue finds the cue for a time, and nothing in the gaps', () => {
  const { cues } = parseCaptions(good);
  assert.equal(activeCue(cues, 0)?.text, 'One');
  assert.equal(activeCue(cues, 999)?.text, 'One');
  assert.equal(activeCue(cues, 1000), null);
  assert.equal(activeCue(cues, 1500)?.text, 'Two');
  assert.equal(activeCue(cues, 2000), null);
});
