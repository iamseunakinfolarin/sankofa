import { ShareSheet, type CardContent } from '../shared/ShareSheet';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAccount } from '../account/Account';
import { useApp } from '../config/app';
import { LockedCard } from '../subscription/Locked';
import type { Cached } from '../data/cache';
import { useSavedItems, type SavedItem } from '../device/saved';
import { Notice, OfflineBanner } from '../shared/Notice';
import { ScreenHeader } from '../shared/ScreenHeader';
import { shareLink, shareText } from '../shared/share';

/**
 * A pushed light screen that reads one thing: the header, then loading, missing,
 * offline or the content. `what` names it in messages ("this proverb").
 */
export function LoadedScreen<T>({
  title,
  fallback,
  what,
  state,
  reload,
  right,
  isEmpty,
  emptyTitle,
  emptyBody,
  paid,
  children,
}: {
  title: string;
  fallback: string;
  what: string;
  state: Cached<T>;
  reload: () => void;
  right?: (data: T) => ReactNode;
  isEmpty: (data: T) => boolean;
  emptyTitle: string;
  emptyBody: string;
  /** The item may be missing because it is paid: a free reader is shown the lock, not "not found". */
  paid?: boolean;
  children: (data: T) => ReactNode;
}) {
  const { light } = useApp().theme;
  const subscribed = useAccount().access.subscribed;
  const ready = state.status === 'ready' && !isEmpty(state.data) ? state.data : null;
  return (
    <View style={{ flex: 1, backgroundColor: light.background }}>
      <ScreenHeader title={title} fallback={fallback} right={ready && right ? right(ready) : undefined} />
      {state.status === 'ready' && state.offline ? <OfflineBanner /> : null}
      {state.status === 'loading' ? (
        <Notice loading />
      ) : state.status === 'not-connected' ? (
        <Notice title="Not connected yet" body="This build has no content server settings." />
      ) : state.status === 'error' ? (
        <Notice title="Not saved on this device yet" body={`${what} needs a connection the first time you open it.`} onRetry={reload} />
      ) : ready === null && paid && !subscribed ? (
        <View style={{ padding: 20 }}>
          <LockedCard title={`${what} comes with a subscription`} body="Today's picks are free, and change every day." testID="item-locked" />
        </View>
      ) : ready === null ? (
        <Notice title={emptyTitle} body={emptyBody} />
      ) : (
        children(ready)
      )}
    </View>
  );
}

/** Chips for picking one language, or all of them. */
export function LanguageFilter({
  items,
  selected,
  onSelect,
}: {
  items: { language_code: string; language_name: string }[];
  selected: string | null;
  onSelect: (code: string | null) => void;
}) {
  const { light, fonts } = useApp().theme;
  const languages = [...new Map(items.map((i) => [i.language_code, i.language_name])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  if (languages.length < 2) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} style={styles.chipRow}>
      {[[null, 'All'] as const, ...languages].map(([code, name]) => {
        const on = selected === code;
        return (
          <Pressable
            key={code ?? 'all'}
            onPress={() => onSelect(code)}
            style={[styles.chip, { borderColor: light.accent, backgroundColor: on ? light.accent : 'transparent' }]}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            testID={`language-${code ?? 'all'}`}
          >
            <Text style={{ color: on ? light.background : light.accent, fontFamily: fonts.uiBold, fontSize: 13 }}>{name}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** Save and Share for one proverb, phrase or fact. */
export function ItemActions({ item, shareMessage, card }: { item: Omit<SavedItem, 'at'>; shareMessage: string; card?: CardContent }) {
  const app = useApp();
  const { light, fonts } = app.theme;
  const { isSaved, toggle } = useSavedItems();
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 1800);
    return () => clearTimeout(timer);
  }, [note]);
  const saved = isSaved(item.type, item.slug);
  const [sheet, setSheet] = useState(false);
  const link = shareLink(app.backend.shareBaseUrl, item.type, item.slug);
  const message = `${shareMessage}\n\n${app.name}${link ? `\n${link}` : ''}`;
  const share = async () => {
    if (card) return setSheet(true);
    const result = await shareText(message);
    if (result !== 'shared') setNote(result === 'copied' ? 'Copied' : 'Could not share');
  };
  return (
    <View style={styles.actions}>
      <Pressable
        onPress={() => toggle(item)}
        style={[styles.action, { borderColor: light.accent }]}
        accessibilityRole="button"
        accessibilityState={{ selected: saved }}
        testID={`save-${item.type}-${item.slug}`}
      >
        <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={17} color={saved ? light.emphasis : light.accent} />
        <Text style={{ color: light.accent, fontFamily: fonts.uiBold, fontSize: 14 }}>{saved ? 'Saved' : 'Save'}</Text>
      </Pressable>
      <Pressable onPress={() => void share()} style={[styles.action, { borderColor: light.accent }]} accessibilityRole="button">
        <Ionicons name="share-outline" size={17} color={light.accent} />
        <Text style={{ color: light.accent, fontFamily: fonts.uiBold, fontSize: 14 }}>Share</Text>
      </Pressable>
      {note ? <Text style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: 13 }}>{note}</Text> : null}
      {card ? <ShareSheet visible={sheet} onClose={() => setSheet(false)} content={card} message={message} /> : null}
    </View>
  );
}

/** The round button that plays a recording. Shows a spinner while it is playing. */
export function PlayButton({
  playing,
  onPress,
  label,
  size = 48,
  testID,
}: {
  playing: boolean;
  onPress: () => void;
  label: string;
  size?: number;
  testID?: string;
}) {
  const { light } = useApp().theme;
  return (
    <Pressable
      onPress={onPress}
      style={[styles.play, { width: size, height: size, borderRadius: size / 2, backgroundColor: light.accent }]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: playing }}
      hitSlop={6}
      testID={testID}
    >
      {playing ? <ActivityIndicator color={light.background} size="small" /> : <Ionicons name="volume-high" size={size * 0.46} color={light.background} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chipRow: { flexGrow: 0 },
  chips: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, height: 40, borderRadius: 20, borderWidth: 1 },
  play: { alignItems: 'center', justifyContent: 'center' },
});
