import { readFile } from 'node:fs/promises';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ImageResponse } from 'next/og';
import type { ReactNode } from 'react';
import { APP_TYPES, ITEM_TYPES, appLink, appStoreUrl, campaignOf, isCrawler, playStoreUrl, type ShareSiteConfig } from './config';
import { countOpen, loadPreview, mediaUrl, plain, type Preview } from './data';

type PageProps = { params: Promise<{ type: string; slug: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
type RouteProps = { params: Promise<{ type: string; slug: string }> };

const SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/;
const LABEL: Record<string, string> = { story: 'Story', short: 'Short', proverb: 'Proverb', phrase: 'Phrase', person: 'Great African', fact: 'Fact' };

function lifespan(p: Preview): string | null {
  const year = (d?: string | null) => (d ? d.slice(0, 4).replace(/^0+/, '') : null);
  const born = year(p.born);
  const died = year(p.died);
  if (born && died) return `${born} to ${died}`;
  if (born) return p.is_living ? `Born ${born}` : `Born ${born}`;
  return died ? `Died ${died}` : null;
}

/** Everything one app's share site is made of. Its route files re-export these. */
export function createSite(config: ShareSiteConfig) {
  const base = config.baseUrl?.replace(/\/+$/, '');
  const c = config.colors;

  async function find(params: RouteProps['params']): Promise<Preview | null> {
    const { type, slug } = await params;
    if (!(ITEM_TYPES as readonly string[]).includes(type) || !SLUG.test(slug)) return null;
    return loadPreview(config, type, slug);
  }

  const css = `
    @font-face { font-family: Display; src: url(/fonts/display) format('truetype'); font-display: swap; }
    @font-face { font-family: Body; src: url(/fonts/body) format('truetype'); font-display: swap; }
    * { box-sizing: border-box; }
    body { margin: 0; background: ${c.background}; color: ${c.text}; font-family: Body, Georgia, serif; font-size: 18px; line-height: 1.6; }
    main { max-width: 640px; margin: 0 auto; padding: 28px 22px 56px; }
    a { color: ${c.accent}; }
    .brand { font-family: Display, Georgia, serif; font-size: 22px; color: ${c.accent}; text-decoration: none; }
    .kicker { font: 700 12px/1.4 system-ui, sans-serif; letter-spacing: 0.12em; text-transform: uppercase; color: ${c.emphasis}; margin: 28px 0 8px; }
    h1 { font-family: Display, Georgia, serif; font-weight: 600; font-size: 34px; line-height: 1.18; color: ${c.accent}; margin: 0 0 12px; overflow-wrap: anywhere; }
    h2 { font-family: Display, Georgia, serif; font-weight: 600; font-size: 22px; color: ${c.accent}; margin: 32px 0 8px; }
    .summary { font-size: 20px; margin: 0 0 8px; }
    .meta, .note, .sources li span, .credit { font: 14px/1.5 system-ui, sans-serif; color: ${c.textMuted}; }
    .hero { width: 100%; border-radius: 14px; display: block; margin: 20px 0 6px; background: ${c.border}; }
    .hero.tall { max-width: 300px; aspect-ratio: 9 / 16; object-fit: cover; }
    .get { background: ${c.surface}; border: 1px solid ${c.border}; border-radius: 16px; padding: 20px; margin: 28px 0; }
    .get p { margin: 0 0 14px; }
    .buttons { display: flex; flex-wrap: wrap; gap: 10px; }
    .button { font: 700 16px/1 system-ui, sans-serif; background: ${c.accent}; color: #fff; padding: 14px 20px; border-radius: 999px; text-decoration: none; }
    .button.quiet { background: transparent; color: ${c.accent}; border: 1px solid ${c.accent}; }
    .sources { padding-left: 20px; } .sources li { margin-bottom: 8px; font-size: 16px; }
    footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid ${c.border}; }
  `;

  function Layout({ children }: { children: ReactNode }) {
    return (
      <html lang="en">
        <body>
          <style dangerouslySetInnerHTML={{ __html: css }} />
          <main>
            <a className="brand" href="/">{config.appName}</a>
            {children}
            <footer className="note">{config.appName}. {config.tagline}</footer>
          </main>
        </body>
      </html>
    );
  }

  function GetTheApp({ type, slug, query }: { type?: string; slug?: string; query: Record<string, string | string[] | undefined> }) {
    const campaign = campaignOf(query);
    const ios = appStoreUrl(config, campaign);
    const android = playStoreUrl(config, campaign);
    return (
      <div className="get" data-testid="get-the-app">
        <p>{type === 'story' ? `Read the whole story in ${config.appName}.` : type === 'short' ? `Watch it in ${config.appName}.` : `There is more like this in ${config.appName}.`}</p>
        <div className="buttons">
          {ios ? <a className="button" href={ios} data-testid="app-store">Get it on the App Store</a> : null}
          {android ? <a className="button" href={android} data-testid="play-store">Get it on Google Play</a> : null}
          {type && slug ? <a className="button quiet" href={appLink(config, type, slug, campaign)} data-testid="open-in-app">Open in the app</a> : null}
        </div>
        {!ios && !android ? <p className="note" style={{ margin: '14px 0 0' }} data-testid="coming-soon">Coming soon to the App Store and Google Play.</p> : null}
      </div>
    );
  }

  async function Page({ params, searchParams }: PageProps) {
    const [item, query, head] = await Promise.all([find(params), searchParams, headers()]);
    if (!item) notFound();
    if (!isCrawler(head.get('user-agent'))) await countOpen(config, item.type, item.slug, campaignOf(query));
    const image = mediaUrl(config, item.image_key);
    const opening = (item.opening ?? []).filter((b) => b.type === 'paragraph' || b.type === 'quote');
    const meta = [
      item.collection_title,
      item.reading_minutes ? `${item.reading_minutes} min read` : null,
      item.type === 'person' ? lifespan(item) : null,
    ].filter(Boolean);
    return (
      <article data-testid={`page-${item.type}`}>
        <p className="kicker">{[LABEL[item.type], item.kicker].filter(Boolean).join(' · ')}</p>
        <h1 lang={item.type === 'proverb' || item.type === 'phrase' ? 'und' : undefined}>{item.title}</h1>
        {item.summary ? <p className="summary">{item.summary}</p> : null}
        {meta.length ? <p className="meta">{meta.join(' · ')}</p> : null}
        {image ? <img className={item.type === 'short' ? 'hero tall' : 'hero'} src={image} alt="" /> : null}
        {item.image_credit ? <p className="credit">{item.image_credit}</p> : null}
        {item.type === 'short' && item.is_dramatized ? <p className="note" data-testid="dramatized">A dramatized retelling</p> : null}
        {opening.map((block, i) => <p key={i} data-testid="opening">{plain(block.text)}</p>)}
        <GetTheApp type={item.type} slug={item.slug} query={query} />
        {item.sources?.length ? (
          <section data-testid="sources">
            <h2>Sources</h2>
            <ol className="sources">
              {item.sources.map((s, i) => (
                <li key={i}>
                  {s.url ? <a href={s.url} rel="noopener nofollow">{s.title}</a> : s.title}
                  <br />
                  <span>{[s.author, s.publisher, s.year].filter(Boolean).join(', ')}</span>
                </li>
              ))}
            </ol>
          </section>
        ) : null}
      </article>
    );
  }

  async function generateMetadata({ params }: PageProps): Promise<Metadata> {
    const item = await find(params).catch(() => null);
    if (!item) return { title: config.appName };
    const title = item.title.length > 90 ? `${item.title.slice(0, 88)}…` : item.title;
    const description = item.summary ?? `${LABEL[item.type]} · ${config.appName}`;
    const path = `/${item.type}/${item.slug}`;
    const image = base ? `${base}${path}/card` : undefined;
    return {
      title: `${title} · ${config.appName}`,
      description,
      alternates: base ? { canonical: `${base}${path}` } : undefined,
      openGraph: { title, description, siteName: config.appName, type: 'article', url: base ? `${base}${path}` : undefined, images: image ? [{ url: image, width: 1200, height: 630 }] : undefined },
      twitter: { card: 'summary_large_image', title, description, images: image ? [image] : undefined },
      other: config.ios.appStoreId ? { 'apple-itunes-app': `app-id=${config.ios.appStoreId}, app-argument=${base ?? ''}${path}` } : undefined,
    };
  }

  /** The picture link checkers show: the item's words on the app's colours. Drawn here, no photo needed. */
  async function card(_request: Request, { params }: RouteProps): Promise<Response> {
    const item = await find(params);
    if (!item) return new Response('Not found', { status: 404 });
    const [display, body] = await Promise.all([readFile(config.fonts.display), readFile(config.fonts.body)]);
    const words = item.title.length > 150 ? `${item.title.slice(0, 148)}…` : item.title;
    const size = words.length > 90 ? 44 : words.length > 45 ? 56 : 72;
    const second = item.type === 'proverb' || item.type === 'phrase' ? item.summary : null;
    return new ImageResponse(
      (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: c.background, padding: 64, borderLeft: `20px solid ${c.accent}` }}>
          <div style={{ display: 'flex', fontFamily: 'Body', fontSize: 24, letterSpacing: 3, color: c.emphasis }}>
            {[LABEL[item.type], item.kicker].filter(Boolean).join(' · ').toUpperCase()}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', fontFamily: 'Display', fontSize: size, lineHeight: 1.15, color: c.accent }}>{words}</div>
            {second ? <div style={{ display: 'flex', fontFamily: 'Body', fontSize: 30, color: c.text, marginTop: 20 }}>{second.slice(0, 160)}</div> : null}
          </div>
          <div style={{ display: 'flex', fontFamily: 'Display', fontSize: 30, color: c.text }}>{config.appName}</div>
        </div>
      ),
      {
        width: 1200,
        height: 630,
        fonts: [{ name: 'Display', data: display, weight: 600 }, { name: 'Body', data: body, weight: 400 }],
        headers: { 'Cache-Control': 'public, max-age=3600' },
      },
    );
  }

  async function Home({ searchParams }: { searchParams: PageProps['searchParams'] }) {
    return (
      <article data-testid="home">
        <h1 style={{ marginTop: 28 }}>{config.appName}</h1>
        <p className="summary">{config.tagline}</p>
        <GetTheApp query={await searchParams} />
      </article>
    );
  }

  function NotFound() {
    return (
      <article data-testid="not-found">
        <h1 style={{ marginTop: 28 }}>This page is not here</h1>
        <p>The link may be mistyped, or the item is no longer published.</p>
      </article>
    );
  }

  async function font(_request: Request, { params }: { params: Promise<{ name: string }> }): Promise<Response> {
    const { name } = await params;
    const file = name === 'display' ? config.fonts.display : name === 'body' ? config.fonts.body : null;
    if (!file) return new Response('Not found', { status: 404 });
    return new Response(new Uint8Array(await readFile(file)), { headers: { 'Content-Type': 'font/ttf', 'Cache-Control': 'public, max-age=31536000, immutable' } });
  }

  const paths = APP_TYPES.map((type) => `/${type}/*`);

  /** Tells iOS that links on this site belong to the app. Needs the Apple team id. */
  function appleAppSiteAssociation(): Response {
    if (!config.ios.teamId) return new Response('Not configured', { status: 404 });
    return Response.json({
      applinks: { details: [{ appIDs: [`${config.ios.teamId}.${config.ios.bundleId}`], components: paths.map((path) => ({ '/': path })) }] },
    });
  }

  /** Tells Android the same. Needs the signing key's fingerprint. */
  function assetLinks(): Response {
    if (!config.android.sha256Fingerprints.length) return new Response('Not configured', { status: 404 });
    return Response.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: { namespace: 'android_app', package_name: config.android.packageName, sha256_cert_fingerprints: config.android.sha256Fingerprints },
      },
    ]);
  }

  const metadata: Metadata = { title: config.appName, description: config.tagline, metadataBase: base ? new URL(base) : undefined };

  return { Layout, Page, Home, NotFound, generateMetadata, metadata, card, font, appleAppSiteAssociation, assetLinks };
}
