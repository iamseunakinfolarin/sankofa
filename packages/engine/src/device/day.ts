import { useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { deviceReady, getDeviceValue, setDeviceValue, useDeviceValue } from './store';

// The reader's own calendar day, and the count of days they opened the app.
// Kept on the device; for a signed-in reader the days also go to their account.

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
  /** Days in a row, ending on the last day opened. */
  run: number;
  /** Every day the app was ever opened. Never goes down. */
  total: number;
};

/** The count of days opened and the current run, from the list of days. */
export function streakOf(days: string[]): Streak {
  const sorted = [...new Set(days)].sort();
  let run = sorted.length ? 1 : 0;
  for (let i = sorted.length - 1; i > 0 && sorted[i - 1] === addDays(sorted[i]!, -1); i--) run++;
  return { run, total: sorted.length };
}

/** Adds a day to the days opened. A day earlier than the last one means the phone's clock was moved back: not counted. */
export function daysAfter(days: string[], day: string): string[] {
  const last = [...days].sort().at(-1);
  return last !== undefined && day <= last ? days : [...days, day];
}

async function recordOpen(): Promise<void> {
  await deviceReady();
  const before = getDeviceValue<string[]>('days', []);
  const after = daysAfter(before, localDay());
  if (after !== before) setDeviceValue('days', after);
}

/** Counts today as a day opened. Mounted once, at the root. */
export function useCountDayOpened(): void {
  const day = useToday();
  useEffect(() => {
    void recordOpen();
  }, [day]);
}

const NO_DAYS: string[] = [];

/** A missed day shows nothing: the run quietly starts again and the total keeps counting. */
export function useStreak(): Streak {
  const [days] = useDeviceValue<string[]>('days', NO_DAYS);
  return useMemo(() => streakOf(days), [days]);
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
