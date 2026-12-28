import { useEffect, useState } from 'react';
import { parseCaptions, type CaptionCue } from './captions';

const cache = new Map<string, Promise<CaptionCue[]>>();

function loadCaptions(url: string): Promise<CaptionCue[]> {
  let pending = cache.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => {
        if (!response.ok) throw new Error(`captions: HTTP ${response.status}`);
        return response.json();
      })
      .then((json) => parseCaptions(json).cues);
    pending.catch(() => cache.delete(url));
    cache.set(url, pending);
  }
  return pending;
}

/** Loads a Short's captions.json. Returns an empty list until it arrives or if it fails. */
export function useCaptions(url: string | null): CaptionCue[] {
  const [cues, setCues] = useState<CaptionCue[]>([]);
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    loadCaptions(url).then(
      (loaded) => !cancelled && setCues(loaded),
      () => !cancelled && setCues([]),
    );
    return () => {
      cancelled = true;
    };
  }, [url]);
  return cues;
}
