import { useEffect } from 'react';
import { AppState, Linking } from 'react-native';
import { useAccount } from '../account/Account';
import { useKidSafe } from '../device/age';
import { localDay } from '../device/day';
import { deviceReady, getDeviceValue, onDeviceChange, setDeviceValue } from '../device/store';
import { installReferrer } from './referrer';

// Where a reader came from, and the few moments the conversion report counts:
// opened the app on a day, and read a first story to the end. Kept in our own database.
// Only for readers aged 13 and over with a session. In kid-safe mode none of this runs:
// no link is read, nothing is kept and nothing is sent.

type GrowthRecord = {
  source?: string;
  campaign?: string;
  /** The Play Store referrer has been asked for (it is read once). */
  referrerRead?: boolean;
  firstStory?: boolean;
  /** What the server already has, and for which reader. A new reader id starts again. */
  sent?: { userId: string; attribution?: boolean; firstStory?: boolean; openDay?: string };
};

const KEY = 'growth';
const read = () => getDeviceValue<GrowthRecord>(KEY, {});
const write = (patch: Partial<GrowthRecord>) => setDeviceValue(KEY, { ...read(), ...patch });

/** The same rule the server applies to a source or campaign label. */
export function cleanLabel(value: string | null | undefined): string | null {
  const label = (value ?? '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9_-]{0,39}$/.test(label) ? label : null;
}

/** Reads ?s= and ?c= (or the utm names) from a link or a Play Store referrer. */
export function campaignIn(text: string | null | undefined): { source: string; campaign: string | null } | null {
  if (!text) return null;
  const query = text.includes('?') ? text.slice(text.indexOf('?') + 1) : text;
  const values = new Map<string, string>();
  for (const pair of query.split('#')[0]!.split('&')) {
    const [name, value = ''] = pair.split('=');
    if (!name) continue;
    try {
      values.set(name, decodeURIComponent(value));
    } catch {
      // A badly formed value is ignored.
    }
  }
  const source = cleanLabel(values.get('s') ?? values.get('utm_source'));
  return source ? { source, campaign: cleanLabel(values.get('c') ?? values.get('utm_campaign')) } : null;
}

/** The first source seen stays, as on the server. */
function noteLink(text: string | null | undefined) {
  const found = campaignIn(text);
  if (found && !read().source) write({ source: found.source, campaign: found.campaign ?? undefined });
}

/** Call when a story has been read to the end. Only the first one is recorded. */
export function noteStoryFinished() {
  if (!getDeviceValue<string | null>('ageBand', null) || getDeviceValue<string | null>('ageBand', null) !== '13_plus') return;
  if (!read().firstStory) write({ firstStory: true });
}

/** Mounted once, inside the account provider. Draws nothing. */
export function GrowthTracker() {
  const kidSafe = useKidSafe();
  const { session } = useAccount();

  // Learn the source: the link that opened the app, and on Android what the Play Store hands over.
  useEffect(() => {
    if (kidSafe) return;
    let live = true;
    void (async () => {
      await deviceReady();
      noteLink(await Linking.getInitialURL().catch(() => null));
      if (live && !read().referrerRead) {
        const referrer = await installReferrer();
        write({ referrerRead: true });
        noteLink(referrer);
      }
    })();
    const listener = Linking.addEventListener('url', ({ url }) => noteLink(url));
    return () => {
      live = false;
      listener.remove();
    };
  }, [kidSafe]);

  // Send what the server does not have yet, for whichever reader is here now.
  useEffect(() => {
    if (kidSafe || !session) return;
    const { client, userId } = session;
    let busy = false;
    const send = async () => {
      if (busy) return;
      busy = true;
      try {
        await deviceReady();
        const record = read();
        const sent = record.sent?.userId === userId ? { ...record.sent } : { userId };
        const today = localDay();
        if (record.source && !sent.attribution) {
          const { error } = await client.rpc('record_attribution', { p_source: record.source, p_campaign: record.campaign ?? null });
          if (!error) sent.attribution = true;
        }
        if (sent.openDay !== today) {
          const { error } = await client.rpc('track', { p_kind: 'open', p_day: today });
          if (!error) sent.openDay = today;
        }
        if (record.firstStory && !sent.firstStory) {
          const { error } = await client.rpc('track', { p_kind: 'first_story', p_day: today });
          if (!error) sent.firstStory = true;
        }
        if (JSON.stringify(sent) !== JSON.stringify(record.sent)) write({ sent });
      } finally {
        busy = false;
      }
    };
    void send();
    const stopDevice = onDeviceChange(() => void send());
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void send();
    });
    return () => {
      stopDevice();
      appState.remove();
    };
  }, [kidSafe, session?.userId, session?.client]);

  return null;
}
