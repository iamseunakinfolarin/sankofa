import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useEvent, useEventListener } from 'expo';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import type { ShortItem } from '../data/shorts';
import { useLinksOut } from '../device/age';
import { useShortGate } from '../subscription/access';
import { LockedCard } from '../subscription/Locked';
import { getDeviceValue, setDeviceValue, useDeviceMark } from '../device/store';
import { activeCue } from './captions';
import { useCaptions } from './useCaptions';

export const DRAMATIZED_LABEL = 'A dramatized retelling';

type Props = {
  short: ShortItem;
  height: number;
  /** This is the Short on screen. */
  current: boolean;
  /** It is on screen and the Shorts tab and the app are in front: it should play. */
  active: boolean;
  /** This Short is on screen or next to it: load its video so a swipe plays at once. */
  near: boolean;
  hasNext: boolean;
  onNext: () => void;
  muted: boolean;
  onToggleMuted: () => void;
  captionsOn: boolean;
  onToggleCaptions: () => void;
  bottomInset: number;
  /** Offer "Read the full story". Off when the Short was opened from that story. */
  showStoryLink?: boolean;
  /** This Short is on today's card, so it is never counted against the daily limit. */
  freeToday?: boolean;
};

export function ShortPage(props: Props) {
  const { short, height, near } = props;
  const app = useApp();
  const posterUrl = mediaUrl(app.backend.mediaBaseUrl, short.poster_key);
  const videoUrl = mediaUrl(app.backend.mediaBaseUrl, short.video_key);

  return (
    <View style={[styles.page, { height, backgroundColor: app.theme.dark.background }]}>
      {posterUrl ? <Image source={posterUrl} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} accessibilityLabel="" /> : null}
      {near && videoUrl ? <ShortPlayer {...props} videoUrl={videoUrl} /> : null}
    </View>
  );
}

function ShortPlayer({
  short,
  videoUrl,
  current,
  active,
  hasNext,
  onNext,
  muted,
  onToggleMuted,
  captionsOn,
  onToggleCaptions,
  bottomInset,
  showStoryLink = true,
  freeToday = false,
}: Props & { videoUrl: string }) {
  const router = useRouter();
  const app = useApp();
  const { dark, fonts } = app.theme;

  // Creating the player starts buffering, even before it is on screen. That is the preload.
  const player = useVideoPlayer({ uri: videoUrl, useCaching: Platform.OS !== 'web' }, (p) => {
    p.loop = false;
    p.timeUpdateEventInterval = 0.1;
    p.muted = muted;
  });

  const [timeMs, setTimeMs] = useState(0);
  const [pausedByUser, setPausedByUser] = useState(false);
  const [ended, setEnded] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [firstFrame, setFirstFrame] = useState(false);
  const { status } = useEvent(player, 'statusChange', { status: player.status });

  useEventListener(player, 'timeUpdate', (event) => setTimeMs(event.currentTime * 1000));
  useEventListener(player, 'playToEnd', () => {
    setEnded(true);
    const watched = getDeviceValue<string[]>('done:short', []);
    if (!watched.includes(short.id)) setDeviceValue('done:short', [...watched, short.id]);
  });

  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);

  // Free readers get a few Shorts a day. The question is asked when this Short comes
  // to the front, and it does not play until the answer is yes.
  const askGate = useShortGate();
  const [gate, setGate] = useState<'unknown' | 'open' | 'closed'>('unknown');
  const [limit, setLimit] = useState(0);
  useEffect(() => {
    if (!current) {
      setGate('unknown');
      return;
    }
    if (!active) return;
    let cancelled = false;
    void askGate(short.id, freeToday).then((answer) => {
      if (cancelled) return;
      setLimit(answer.limit);
      setGate(answer.allowed ? 'open' : 'closed');
    });
    return () => {
      cancelled = true;
    };
  }, [askGate, short.id, freeToday, current, active]);

  const shouldPlay = active && gate === 'open' && !pausedByUser && !ended && !infoOpen;
  useEffect(() => {
    if (shouldPlay) player.play();
    else player.pause();
  }, [player, shouldPlay]);

  // Swiping away resets the Short, so coming back starts it from the beginning.
  // Leaving the tab or the app only pauses it.
  useEffect(() => {
    if (current) return;
    setPausedByUser(false);
    setEnded(false);
    setInfoOpen(false);
    setTimeMs(0);
    if (player.currentTime > 0) player.currentTime = 0;
  }, [player, current]);

  const cues = useCaptions(captionsOn ? mediaUrl(app.backend.mediaBaseUrl, short.captions_key) : null);
  const cue = captionsOn && !ended ? activeCue(cues, timeMs) : null;

  const linksOut = useLinksOut();
  const [liked, toggleLike] = useDeviceMark('like', 'short', short.id);
  const [saved, toggleSave] = useDeviceMark('save', 'short', short.id);

  const durationMs = player.duration > 0 ? player.duration * 1000 : short.duration_ms;
  const progress = ended ? 1 : Math.min(1, durationMs > 0 ? timeMs / durationMs : 0);

  const share = () => {
    const base = app.backend.shareBaseUrl?.replace(/\/+$/, '');
    const link = base ? `${base}/short/${short.slug}` : null;
    void Share.share({ message: link ? `${short.title}\n${link}` : `${short.title}, on ${app.name}` }).catch(() => {});
  };

  const replay = () => {
    setEnded(false);
    setPausedByUser(false);
    setInfoOpen(false);
    player.replay();
  };

  const panelOpen = ended || infoOpen;
  const ui = { fontFamily: fonts.ui };
  const uiBold = { fontFamily: fonts.uiBold };

  return (
    <View style={StyleSheet.absoluteFill}>
      <VideoView
        player={player}
        style={[StyleSheet.absoluteFill, !firstFrame && styles.hidden]}
        contentFit="cover"
        nativeControls={false}
        playsInline
        allowsPictureInPicture={false}
        fullscreenOptions={{ enable: false }}
        onFirstFrameRender={() => setFirstFrame(true)}
      />

      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={() => setPausedByUser((p) => !p)}
        accessibilityRole="button"
        accessibilityLabel={pausedByUser ? 'Play' : 'Pause'}
        testID={`short-surface-${short.slug}`}
      >
        {pausedByUser && !panelOpen ? (
          <View style={styles.center}>
            <Ionicons name="play" size={64} color="rgba(255,255,255,0.85)" />
          </View>
        ) : null}
        {active && status === 'loading' && !pausedByUser ? (
          <View style={styles.center}>
            <ActivityIndicator color={dark.accent} />
          </View>
        ) : null}
        {status === 'error' ? (
          <View style={styles.center}>
            <Text style={[ui, styles.errorText, { color: dark.text }]}>This video could not be loaded.</Text>
          </View>
        ) : null}
      </Pressable>

      {gate === 'closed' ? (
        <View style={[StyleSheet.absoluteFill, styles.gate]} testID="short-locked">
          <LockedCard
            dark
            title={`You have watched today's ${limit} free Shorts`}
            body="More tomorrow. A subscription has no daily limit."
            testID="short-lock"
          />
        </View>
      ) : null}

      <LinearGradient colors={['rgba(14,11,9,0)', 'rgba(14,11,9,0.85)']} style={styles.scrim} pointerEvents="none" />

      {cue ? (
        <View style={[styles.captionWrap, { bottom: bottomInset + 150 }]} pointerEvents="none">
          <Text style={[uiBold, styles.caption]} accessibilityLiveRegion="polite" testID="caption">
            {cue.text}
          </Text>
        </View>
      ) : null}

      {panelOpen ? null : (
      <View style={[styles.actions, { bottom: bottomInset + 24 }]}>
        <ActionButton icon={liked ? 'heart' : 'heart-outline'} label={liked ? 'Unlike' : 'Like'} on={liked} onPress={toggleLike} />
        <ActionButton icon={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? 'Remove from saved' : 'Save'} on={saved} onPress={toggleSave} />
        <ActionButton icon="arrow-redo-outline" label="Share" onPress={share} />
        <ActionButton
          icon={captionsOn ? 'chatbox-ellipses' : 'chatbox-ellipses-outline'}
          label={captionsOn ? 'Turn captions off' : 'Turn captions on'}
          on={captionsOn}
          onPress={onToggleCaptions}
        />
        <ActionButton icon={muted ? 'volume-mute' : 'volume-high-outline'} label={muted ? 'Turn sound on' : 'Mute'} onPress={onToggleMuted} />
      </View>
      )}

      {panelOpen ? null : (
      <View style={[styles.meta, { bottom: bottomInset + 24 }]} pointerEvents="box-none">
        <Text style={[uiBold, styles.pillar, { color: dark.accent }]}>{short.pillar_name.toUpperCase()}</Text>
        <Text style={[styles.title, { color: dark.text, fontFamily: fonts.display }]} numberOfLines={3} accessibilityRole="header">
          {short.title}
        </Text>
        {short.is_dramatized ? <Text style={[ui, styles.dramatized, { color: dark.textMuted }]}>{DRAMATIZED_LABEL}</Text> : null}
        <View style={styles.links}>
          <Pressable onPress={() => setInfoOpen(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Show sources">
            <Text style={[ui, styles.sourcesLink, { color: dark.text }]}>Sources ({short.sources.length})</Text>
          </Pressable>
          {showStoryLink && short.story_slug ? (
            <Pressable onPress={() => router.push(`/story/${short.story_slug}`)} hitSlop={10} accessibilityRole="button" testID="read-story">
              <Text style={[uiBold, styles.storyLink, { color: dark.accent }]}>Read the full story</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      )}

      <View style={styles.progressTrack} accessibilityRole="progressbar" accessibilityLabel="How far through the Short you are" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
        <View style={[styles.progressFill, { width: `${progress * 100}%`, backgroundColor: dark.accent }]} testID="progress" />
      </View>

      {panelOpen ? (
        <View style={[styles.panel, { paddingBottom: bottomInset + 28 }]} testID="short-panel">
          <ScrollView contentContainerStyle={styles.panelContent}>
            {short.is_dramatized ? (
              <Text style={[uiBold, styles.panelLabel, { color: dark.accent }]}>{DRAMATIZED_LABEL.toUpperCase()}</Text>
            ) : null}
            <Text style={[styles.panelTitle, { color: dark.text, fontFamily: fonts.display }]}>{short.title}</Text>
            {short.description ? <Text style={[ui, styles.panelBody, { color: dark.textMuted }]}>{short.description}</Text> : null}
            <Text style={[uiBold, styles.panelHeading, { color: dark.text }]}>Sources</Text>
            {short.sources.map((source, i) => {
              const detail = [source.author, source.publisher, source.year].filter(Boolean).join(', ');
              const text = (
                <Text style={[ui, styles.source, { color: dark.textMuted }]}>
                  <Text style={{ color: dark.text }}>{source.title}</Text>
                  {detail ? `. ${detail}` : ''}
                </Text>
              );
              // In kid-safe mode nothing leads out of the app, so a web address is not a link.
              return source.url && linksOut ? (
                <Pressable key={i} onPress={() => void Linking.openURL(source.url!)} accessibilityRole="link">
                  {text}
                </Pressable>
              ) : (
                <View key={i}>{text}</View>
              );
            })}
          </ScrollView>
          <View style={styles.panelButtons}>
            {ended && hasNext ? (
              <Pressable style={[styles.primaryButton, { backgroundColor: dark.accent }]} onPress={onNext} accessibilityRole="button">
                <Text style={[uiBold, styles.primaryButtonText, { color: dark.background }]}>Next short</Text>
              </Pressable>
            ) : null}
            <Pressable
              style={[styles.secondaryButton, { borderColor: dark.border }]}
              onPress={ended ? replay : () => setInfoOpen(false)}
              accessibilityRole="button"
            >
              <Text style={[uiBold, styles.secondaryButtonText, { color: dark.text }]}>{ended ? 'Watch again' : 'Back to video'}</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}

function ActionButton({
  icon,
  label,
  on,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  on?: boolean;
  onPress: () => void;
}) {
  const { dark } = useApp().theme;
  return (
    <Pressable onPress={onPress} hitSlop={8} style={styles.action} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!on }}>
      <Ionicons name={icon} size={28} color={on ? dark.accent : dark.text} />
    </Pressable>
  );
}

const FILL = { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 } as const;

const styles = StyleSheet.create({
  gate: { backgroundColor: 'rgba(14,11,9,0.88)', justifyContent: 'center', padding: 24, zIndex: 5 },
  page: { width: '100%', overflow: 'hidden' },
  hidden: { opacity: 0 },
  center: { ...FILL, alignItems: 'center', justifyContent: 'center' },
  errorText: { fontSize: 15 },
  scrim: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '42%',
  },
  captionWrap: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  caption: {
    color: '#FFFFFF',
    fontSize: 21,
    lineHeight: 28,
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.9)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  actions: { position: 'absolute', right: 10, alignItems: 'center', gap: 18 },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  meta: { position: 'absolute', left: 18, right: 76, gap: 6 },
  pillar: { fontSize: 11, letterSpacing: 1.4 },
  title: { fontSize: 24, lineHeight: 29 },
  dramatized: { fontSize: 13 },
  links: { flexDirection: 'row', alignItems: 'center', gap: 18, marginTop: 2 },
  sourcesLink: { fontSize: 13, textDecorationLine: 'underline' },
  storyLink: { fontSize: 13 },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.22)' },
  progressFill: { height: 3 },
  panel: { ...FILL, backgroundColor: 'rgba(14,11,9,0.93)', paddingTop: 96, paddingHorizontal: 24 },
  panelContent: { gap: 10, paddingBottom: 24 },
  panelLabel: { fontSize: 11, letterSpacing: 1.4 },
  panelTitle: { fontSize: 28, lineHeight: 34 },
  panelBody: { fontSize: 15, lineHeight: 22 },
  panelHeading: { fontSize: 14, marginTop: 14 },
  source: { fontSize: 14, lineHeight: 20 },
  panelButtons: { gap: 10 },
  primaryButton: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  primaryButtonText: { fontSize: 16 },
  secondaryButton: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  secondaryButtonText: { fontSize: 16 },
});
