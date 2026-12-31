import { useCallback } from 'react';
import { useDeviceValue } from './store';

// Proverbs, phrases and facts the reader has saved. Like saved stories and quotes,
// these stay on the device until accounts exist.

export type SavedItem = {
  type: 'proverb' | 'phrase' | 'fact';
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
