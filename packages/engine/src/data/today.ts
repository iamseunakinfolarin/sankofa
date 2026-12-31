import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCached } from './cache';
import { rows, type Fact, type PersonCard, type Phrase, type Proverb } from './daily';
import type { ShortItem } from './shorts';
import type { StoryListing } from './stories';

/** The day's picks. A kind with nothing published is null and its card is left out. */
export type TodayCards = {
  /** The story of the day is a story or a Short, never both. */
  story: StoryListing | null;
  short: ShortItem | null;
  proverb: Proverb | null;
  phrase: Phrase | null;
  /** The day's phrase in each language, for readers who chose a favorite. */
  phrases_by_language: Record<string, Phrase>;
  person: PersonCard | null;
  fact: Fact | null;
};

type Row = { date: string; cards: TodayCards };

/**
 * The cards for the reader's own calendar day. The server decides the picks,
 * so everyone sees the same ones; the app only says which day it is here.
 */
export function useTodayCards(day: string) {
  useEffect(() => {
    // Earlier days' cards are no longer needed on the device.
    AsyncStorage.getAllKeys()
      .then((keys) => AsyncStorage.multiRemove(keys.filter((k) => k.startsWith('psc:today:') && k !== `psc:today:${day}`)))
      .catch(() => {});
  }, [day]);
  return useCached<TodayCards | null>(`today:${day}`, async (client) => {
    const exact = await rows<Row>(client.from('today_cards').select('date,cards').eq('date', day).limit(1));
    if (exact[0]) return exact[0].cards;
    // The phone's date is far from the real one: show the server's own today.
    const near = await rows<Row>(client.from('today_cards').select('date,cards').order('date').limit(3));
    return near[Math.min(1, near.length - 1)]?.cards ?? null;
  });
}
