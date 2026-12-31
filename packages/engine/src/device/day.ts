import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { deviceReady, getDeviceValue, setDeviceValue, useDeviceValue } from './store';

// The reader's own calendar day, and the count of days they opened the app.
// Both stay on the device until accounts exist.

/** A calendar day as "2027-01-04", in the phone's own time zone. */
export function localDay(now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

export function addDays(day: string, count: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return localDay(new Date(y!, m! - 1, d! + count));
}

/** "Monday 4 January" */
export function dayTitle(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Today's date, kept current when midnight passes or the app comes back to the front. */
export function useToday(): string {
  const [day, setDay] = useState(localDay);
  useEffect(() => {
    const check = () => setDay(localDay());
    const timer = setInterval(check, 30_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, []);
  return day;
}

export type Streak = {
  /** The last day the app was opened. */
  last: string | null;
  /** Days in a row, ending on `last`. */
  run: number;
  /** Every day the app was ever opened. Never goes down. */
  total: number;
};

const NO_STREAK: Streak = { last: null, run: 0, total: 0 };

/** The streak after opening the app on `day`. A missed day quietly starts the run again at 1. */
export function streakAfter(streak: Streak, day: string): Streak {
  // Same day, or the phone's clock was moved back: nothing to count.
  if (streak.last !== null && day <= streak.last) return streak;
  const run = streak.last === addDays(day, -1) ? streak.run + 1 : 1;
  return { last: day, run, total: streak.total + 1 };
}

async function recordOpen(): Promise<void> {
  await deviceReady();
  const before = getDeviceValue<Streak>('streak', NO_STREAK);
  const after = streakAfter(before, localDay());
  if (after !== before) setDeviceValue('streak', after);
}

/** Counts today as a day opened. Mounted once, at the root. */
export function useCountDayOpened(): void {
  const day = useToday();
  useEffect(() => {
    void recordOpen();
  }, [day]);
}

export function useStreak(): Streak {
  return useDeviceValue<Streak>('streak', NO_STREAK)[0];
}

/** Which of today's cards the reader has opened. Starts empty again each day. */
export function useOpenedCards(day: string): [string[], (kind: string) => void] {
  const [saved, setSaved] = useDeviceValue<{ day: string; kinds: string[] }>('today:opened', { day, kinds: [] });
  const kinds = saved.day === day ? saved.kinds : [];
  return [kinds, (kind) => setSaved({ day, kinds: kinds.includes(kind) ? kinds : [...kinds, kind] })];
}

/** The language the reader wants to see first, as a language code. */
export function useFavoriteLanguage(): [string | null, (code: string | null) => void] {
  return useDeviceValue<string | null>('favoriteLanguage', null);
}
