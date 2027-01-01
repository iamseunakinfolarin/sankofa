import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useContentClient, useReaderVersion } from '../config/app';

// Content the reader has already opened is kept on the device, so it can be read
// again with no connection. Kept apart from the small preference store ("ps:")
// because stories are much larger and are only read when asked for.
const PREFIX = 'psc:';

export type Cached<T> =
  | { status: 'loading' }
  | { status: 'not-connected' }
  /** Nothing saved on the device and the network read failed. */
  | { status: 'error' }
  /** offline: the network read failed and this is the copy saved on the device. */
  | { status: 'ready'; data: T; offline: boolean };

async function readSaved<T>(key: string): Promise<T | null> {
  try {
    const text = await AsyncStorage.getItem(PREFIX + key);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

/**
 * Reads content from the network and keeps a copy on the device. The saved copy
 * is shown at once; the fresh one replaces it when it arrives. With no network,
 * the saved copy stays.
 */
export function useCached<T>(
  key: string | null,
  fetcher: (client: SupabaseClient) => Promise<T>,
): { state: Cached<T>; reload: () => void } {
  const client = useContentClient();
  const version = useReaderVersion();
  const [state, setState] = useState<Cached<T>>(client ? { status: 'loading' } : { status: 'not-connected' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!client || !key) return;
    let cancelled = false;
    let shown = false;
    setState({ status: 'loading' });

    void readSaved<T>(key).then((saved) => {
      if (cancelled || shown || saved === null) return;
      setState({ status: 'ready', data: saved, offline: false });
    });
    fetcher(client).then(
      (data) => {
        if (cancelled) return;
        shown = true;
        setState({ status: 'ready', data, offline: false });
        AsyncStorage.setItem(PREFIX + key, JSON.stringify(data)).catch(() => {});
      },
      async () => {
        const saved = await readSaved<T>(key);
        if (cancelled) return;
        shown = true;
        setState(saved === null ? { status: 'error' } : { status: 'ready', data: saved, offline: true });
      },
    );
    return () => {
      cancelled = true;
    };
    // The fetcher is identified by the key: callers pass a new key when the request changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client, key, attempt, version]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, reload };
}
