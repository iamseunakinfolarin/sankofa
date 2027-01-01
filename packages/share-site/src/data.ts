import type { Campaign, ShareSiteConfig } from './config';

export type Source = { title: string; author?: string | null; publisher?: string | null; year?: number | null; url?: string | null };
export type Block = { id?: string; type: string; text?: unknown; level?: number };
export type Preview = {
  type: string;
  slug: string;
  title: string;
  summary: string | null;
  kicker: string | null;
  image_key?: string | null;
  image_credit?: string | null;
  opening?: Block[];
  sources?: Source[];
  collection_title?: string | null;
  reading_minutes?: number | null;
  is_dramatized?: boolean;
  born?: string | null;
  died?: string | null;
  is_living?: boolean;
};

async function rpc(config: ShareSiteConfig, name: string, args: Record<string, unknown>): Promise<unknown> {
  if (!config.supabaseUrl || !config.supabasePublishableKey) return null;
  const response = await fetch(`${config.supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: config.supabasePublishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`${name} answered ${response.status}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

/** What the page may show. Null when there is no such published item. */
export async function loadPreview(config: ShareSiteConfig, type: string, slug: string): Promise<Preview | null> {
  return (await rpc(config, 'share_preview', { p_type: type, p_slug: slug })) as Preview | null;
}

/** Adds one to an anonymous daily total. Nothing about the visitor is sent. */
export async function countOpen(config: ShareSiteConfig, type: string, slug: string, c: Campaign): Promise<void> {
  await rpc(config, 'count_link_open', { p_type: type, p_slug: slug, p_source: c.source, p_campaign: c.campaign }).catch(() => {});
}

export function mediaUrl(config: ShareSiteConfig, key: string | null | undefined): string | null {
  return key && config.mediaBaseUrl ? `${config.mediaBaseUrl.replace(/\/+$/, '')}/${key}` : null;
}

/** Story text arrives as plain strings or as marked-up spans; the page needs only the words. */
export function plain(text: unknown): string {
  if (typeof text === 'string') return text.replace(/\*\*|__|\*|_/g, '');
  if (Array.isArray(text)) return text.map((span) => (typeof span === 'string' ? span : plain((span as { text?: unknown }).text))).join('');
  return '';
}
