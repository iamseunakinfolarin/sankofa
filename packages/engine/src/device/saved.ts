import { useCallback } from 'react';
import { useDeviceValue } from './store';

// Proverbs, phrases and facts the reader has saved, kept on the device. For a reader
// who has signed in, `account/sync.ts` also copies them to their account.

export type SavedItem = {
  type: 'proverb' | 'phrase' | 'fact';
  /** The item's id on the server, so the save can follow the reader to another phone. */
  id?: string;
  slug: string;
  /** The main line: the proverb or phrase in its own language, or the fact. */
  text: string;
  /** A second line: the translation. */
  detail: string | null;
  at: number;
};

export function useSavedItems(): {
  items: SavedItem[];
  isSaved: (type: SavedItem['type'], slug: string) => boolean;
  toggle: (item: Omit<SavedItem, 'at'>) => void;
} {
  const [items, setItems] = useDeviceValue<SavedItem[]>('saved:items', []);
  const isSaved = useCallback((type: SavedItem['type'], slug: string) => items.some((i) => i.type === type && i.slug === slug), [items]);
  const toggle = useCallback(
    (item: Omit<SavedItem, 'at'>) =>
      setItems(
        isSaved(item.type, item.slug)
          ? items.filter((i) => !(i.type === item.type && i.slug === item.slug))
          : [{ ...item, at: Date.now() }, ...items],
      ),
    [isSaved, items, setItems],
  );
  return { items, isSaved, toggle };
}
