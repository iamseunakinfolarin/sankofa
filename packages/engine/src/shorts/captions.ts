// Captions are data, not pixels. This file has no React or React Native imports
// so the content tools can use it too.

export type CaptionCue = { start_ms: number; end_ms: number; text: string };
export type Captions = { version: 1; language: string; cues: CaptionCue[] };

/** Validates a parsed captions.json. Throws with a readable message when it is wrong. */
export function parseCaptions(input: unknown): Captions {
  if (typeof input !== 'object' || input === null) throw new Error('captions: expected an object');
  const obj = input as Record<string, unknown>;
  if (obj.version !== 1) throw new Error('captions: "version" must be 1');
  if (typeof obj.language !== 'string' || obj.language.length === 0) {
    throw new Error('captions: "language" must be a language code such as "en"');
  }
  if (!Array.isArray(obj.cues) || obj.cues.length === 0) throw new Error('captions: "cues" must be a non-empty list');

  const cues: CaptionCue[] = [];
  let previousEnd = 0;
  obj.cues.forEach((raw, i) => {
    const cue = raw as Record<string, unknown>;
    const { start_ms, end_ms, text } = cue ?? {};
    if (!Number.isInteger(start_ms) || !Number.isInteger(end_ms) || typeof text !== 'string') {
      throw new Error(`captions: cue ${i + 1} needs whole-number start_ms and end_ms, and text`);
    }
    const start = start_ms as number;
    const end = end_ms as number;
    if (start < 0 || end <= start) throw new Error(`captions: cue ${i + 1} must end after it starts`);
    if (start < previousEnd) throw new Error(`captions: cue ${i + 1} starts before cue ${i} ends`);
    if (text.trim().length === 0) throw new Error(`captions: cue ${i + 1} has no text`);
    previousEnd = end;
    cues.push({ start_ms: start, end_ms: end, text: text.trim() });
  });
  return { version: 1, language: obj.language, cues };
}

/** The cue to show at a playback time, or null between cues. Cues are sorted and do not overlap. */
export function activeCue(cues: readonly CaptionCue[], timeMs: number): CaptionCue | null {
  let lo = 0;
  let hi = cues.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const cue = cues[mid]!;
    if (timeMs < cue.start_ms) hi = mid - 1;
    else if (timeMs >= cue.end_ms) lo = mid + 1;
    else return cue;
  }
  return null;
}
