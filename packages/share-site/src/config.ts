// What one app's share site needs to know. The app's own folder (apps/<app>-share) supplies it.
export type ShareSiteConfig = {
  /** EXPO_PUBLIC_APP_NAME. The name is never written in code. */
  appName: string;
  tagline: string;
  supabaseUrl: string | undefined;
  supabasePublishableKey: string | undefined;
  mediaBaseUrl: string | undefined;
  /** The site's own address, EXPO_PUBLIC_SHARE_BASE_URL. */
  baseUrl: string | undefined;
  /** The app's link scheme, as in its Expo config. */
  scheme: string;
  colors: { background: string; surface: string; text: string; textMuted: string; accent: string; emphasis: string; border: string };
  /** Absolute paths of the font files the share image is drawn with. */
  fonts: { display: string; body: string };
  ios: { bundleId: string; appStoreId?: string; teamId?: string; providerToken?: string };
  android: { packageName: string; listed: boolean; sha256Fingerprints: string[] };
};

export const ITEM_TYPES = ['story', 'short', 'proverb', 'phrase', 'person', 'fact'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
/** The kinds the app has a screen for. A fact opens the facts list. */
export const APP_TYPES: readonly string[] = ['story', 'short', 'proverb', 'phrase', 'person'];

/** The same rule the database applies to a source or campaign label. */
export function cleanLabel(value: unknown): string | null {
  const text = (Array.isArray(value) ? value[0] : value);
  if (typeof text !== 'string') return null;
  const label = text.trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,39}$/.test(label) ? label : null;
}

export type Campaign = { source: string | null; campaign: string | null };

/** A link's source: ?s= and ?c=, or the usual utm names. */
export function campaignOf(query: Record<string, string | string[] | undefined>): Campaign {
  return { source: cleanLabel(query.s ?? query.utm_source), campaign: cleanLabel(query.c ?? query.utm_campaign) };
}

/** Google Play hands the referrer to the app on first open, so the source survives the install. */
export function playStoreUrl(config: ShareSiteConfig, c: Campaign): string | null {
  if (!config.android.listed) return null;
  const referrer = [c.source ? `utm_source=${c.source}` : '', c.campaign ? `utm_campaign=${c.campaign}` : ''].filter(Boolean).join('&');
  return `https://play.google.com/store/apps/details?id=${config.android.packageName}${referrer ? `&referrer=${encodeURIComponent(referrer)}` : ''}`;
}

/** Apple passes nothing to the app. The campaign token shows up only in Apple's own totals. */
export function appStoreUrl(config: ShareSiteConfig, c: Campaign): string | null {
  if (!config.ios.appStoreId) return null;
  const token = [c.source, c.campaign].filter(Boolean).join('_').slice(0, 40);
  const query = token && config.ios.providerToken ? `?pt=${config.ios.providerToken}&ct=${token}&mt=8` : '';
  return `https://apps.apple.com/app/id${config.ios.appStoreId}${query}`;
}

export function appLink(config: ShareSiteConfig, type: string, slug: string, c: Campaign): string {
  const query = [c.source ? `s=${c.source}` : '', c.campaign ? `c=${c.campaign}` : ''].filter(Boolean).join('&');
  const path = APP_TYPES.includes(type) ? `${type}/${slug}` : `${type}s`;
  return `${config.scheme}://${path}${query ? `?${query}` : ''}`;
}

/** Link checkers and crawlers are not readers; their visits are not counted. */
export function isCrawler(userAgent: string | null): boolean {
  return !userAgent || /bot|crawl|spider|preview|facebookexternalhit|whatsapp|slack|telegram|discord|linkedin|pinterest|embedly|curl|wget|headless|lighthouse/i.test(userAgent);
}
