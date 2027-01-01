import { useCallback } from 'react';
import { useAccount } from '../account/Account';
import { useApp } from '../config/app';
import { localDay } from '../device/day';
import { getDeviceValue, setDeviceValue } from '../device/store';

export type ShortGate = { allowed: boolean; used: number; limit: number };

/** The phone's own count of Shorts started today. Used when there is no session to count against. */
function countOnDevice(shortId: string, limit: number, free: boolean): ShortGate {
  const day = localDay();
  const saved = getDeviceValue<{ day: string; ids: string[] }>('shorts:today', { day, ids: [] });
  const ids = saved.day === day ? saved.ids : [];
  if (free || ids.includes(shortId)) return { allowed: true, used: ids.length, limit };
  if (ids.length >= limit) return { allowed: false, used: ids.length, limit };
  setDeviceValue('shorts:today', { day, ids: [...ids, shortId] });
  return { allowed: true, used: ids.length + 1, limit };
}

/**
 * Asks whether a Short may start, and counts it. The server counts for any reader with
 * a session. In kid-safe mode there is no session, so the phone counts for itself.
 * `free`: the Short is on today's card, which is never counted.
 */
export function useShortGate(): (shortId: string, free?: boolean) => Promise<ShortGate> {
  const { session, access } = useAccount();
  const limit = useApp().limits.freeShortsPerDay;
  return useCallback(
    async (shortId, free = false) => {
      if (access.subscribed) return { allowed: true, used: 0, limit };
      if (session) {
        const { data, error } = await session.client.rpc('start_short', { p_short_id: shortId, p_day: localDay() });
        if (!error && data) return data as ShortGate;
      }
      return countOnDevice(shortId, limit, free);
    },
    [session, access.subscribed, limit],
  );
}
