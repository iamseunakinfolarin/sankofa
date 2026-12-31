import { useDeviceLoaded, useDeviceValue } from './store';

// The reader's age group, from the age screen. Only the group is kept, never the
// year of birth, and it is kept on this device only.

export type AgeBand = 'under_13' | '13_plus';

/**
 * The group for a year of birth. A year alone cannot say whether this year's
 * birthday has passed, so a reader who might still be under the age is treated
 * as under it.
 */
export function ageBandFor(birthYear: number, minimumAccountAge: number, now = new Date()): AgeBand {
  return now.getFullYear() - birthYear - 1 >= minimumAccountAge ? '13_plus' : 'under_13';
}

/** `undefined` while the phone's storage is still being read; `null` when the age screen has not been answered. */
export function useAgeBand(): [AgeBand | null | undefined, (band: AgeBand | null) => void] {
  const loaded = useDeviceLoaded();
  const [band, setBand] = useDeviceValue<AgeBand | null>('ageBand', null);
  return [loaded ? band : undefined, setBand];
}

/** Kid-safe mode: no account, no sign-in, nothing written to the server, no links out of the app. */
export function useKidSafe(): boolean {
  return useAgeBand()[0] !== '13_plus';
}

/** Whether a web address may open outside the app. Never in kid-safe mode. */
export function useLinksOut(): boolean {
  return !useKidSafe();
}
