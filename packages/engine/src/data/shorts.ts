import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import { useContentClient } from '../config/app';

export type SourceCitation = {
  title: string;
  author: string | null;
  publisher: string | null;
  year: number | null;
  url: string | null;
};

export type ShortItem = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  is_dramatized: boolean;
  duration_ms: number;
  video_key: string;
  poster_key: string;
  captions_key: string;
  pillar_slug: string;
  pillar_name: string;
  story_slug: string | null;
  sources: SourceCitation[];
};

export async function fetchShortsFeed(client: SupabaseClient): Promise<ShortItem[]> {
  const { data, error } = await client
    .from('shorts_feed')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('published_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as ShortItem[];
}

export type ShortsFeedState =
  | { status: 'loading' }
  | { status: 'not-connected' }
  | { status: 'error'; message: string }
  | { status: 'ready'; shorts: ShortItem[] };

export function useShortsFeed(): { state: ShortsFeedState; reload: () => void } {
  const client = useContentClient();
  const [state, setState] = useState<ShortsFeedState>(client ? { status: 'loading' } : { status: 'not-connected' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    setState({ status: 'loading' });
    fetchShortsFeed(client).then(
      (shorts) => !cancelled && setState({ status: 'ready', shorts }),
      (error: Error) => !cancelled && setState({ status: 'error', message: error.message }),
    );
    return () => {
      cancelled = true;
    };
  }, [client, attempt]);

  const reload = useCallback(() => setAttempt((n) => n + 1), []);
  return { state, reload };
}
