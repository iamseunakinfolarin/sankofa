import { useCallback } from 'react';
import { useDeviceValue } from './store';

// What this reader has read, saved and chosen, kept on the device. For a reader who
// has signed in, `account/sync.ts` also copies it to their account.

export type ReadingMark = {
  /** The story's id on the server, so the mark can follow the reader to another phone. */
  id?: string;
  title: string;
  collectionSlug: string | null;
  /** 0 to 1: how far down the story the reader got. */
  position: number;
  done: boolean;
  /** When it was last read, in milliseconds. */
  at: number;
};

export function useReadingMarks(): [Record<string, ReadingMark>, (slug: string, mark: ReadingMark) => void] {
  const [marks, setMarks] = useDeviceValue<Record<string, ReadingMark>>('reading', {});
  const set = useCallback((slug: string, mark: ReadingMark) => setMarks({ ...marks, [slug]: mark }), [marks, setMarks]);
  return [marks, set];
}

export type SavedStory = { id?: string; slug: string; title: string; collectionTitle: string | null; at: number };

export function useSavedStories(): { saved: SavedStory[]; isSaved: (slug: string) => boolean; toggle: (story: Omit<SavedStory, 'at'>) => void } {
  const [saved, setSaved] = useDeviceValue<SavedStory[]>('saved:stories', []);
  const isSaved = useCallback((slug: string) => saved.some((s) => s.slug === slug), [saved]);
  const toggle = useCallback(
    (story: Omit<SavedStory, 'at'>) =>
      setSaved(isSaved(story.slug) ? saved.filter((s) => s.slug !== story.slug) : [{ ...story, at: Date.now() }, ...saved]),
    [isSaved, saved, setSaved],
  );
  return { saved, isSaved, toggle };
}

export type SavedQuote = { storyId?: string; storySlug: string; storyTitle: string; blockId: string; text: string; at: number };

export function useSavedQuotes(): {
  quotes: SavedQuote[];
  isSaved: (storySlug: string, blockId: string) => boolean;
  toggle: (quote: Omit<SavedQuote, 'at'>) => void;
} {
  const [quotes, setQuotes] = useDeviceValue<SavedQuote[]>('saved:quotes', []);
  const isSaved = useCallback(
    (storySlug: string, blockId: string) => quotes.some((q) => q.storySlug === storySlug && q.blockId === blockId),
    [quotes],
  );
  const toggle = useCallback(
    (quote: Omit<SavedQuote, 'at'>) =>
      setQuotes(
        isSaved(quote.storySlug, quote.blockId)
          ? quotes.filter((q) => !(q.storySlug === quote.storySlug && q.blockId === quote.blockId))
          : [{ ...quote, at: Date.now() }, ...quotes],
      ),
    [isSaved, quotes, setQuotes],
  );
  return { quotes, isSaved, toggle };
}

/** Story text sizes, smallest to largest. The reader's choice is remembered. */
export const TEXT_SIZES = [16, 18, 20, 23] as const;

export function useTextSize(): [number, () => void] {
  const [index, setIndex] = useDeviceValue('reader:textSize', 1);
  const next = useCallback(() => setIndex((index + 1) % TEXT_SIZES.length), [index, setIndex]);
  return [TEXT_SIZES[index] ?? TEXT_SIZES[1], next];
}
