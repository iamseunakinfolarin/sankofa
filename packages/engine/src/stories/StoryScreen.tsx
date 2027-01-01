import { noteStoryFinished } from '../growth/Growth';
import { ShareSheet } from '../shared/ShareSheet';
import { shareLink } from '../shared/share';
import type React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import { useCollectionStories, useStory, type StoryBlock, type StoryPage } from '../data/stories';
import { useReadingMarks, useSavedQuotes, useSavedStories, useTextSize } from '../device/reading';
import { Notice, OfflineBanner } from '../shared/Notice';
import { plainText, RichText } from '../shared/RichText';
import { HeaderButton, ScreenHeader } from '../shared/ScreenHeader';
import { SourceList } from '../shared/SourceList';
import { LockedCard } from '../subscription/Locked';
import { PatternRule } from '../shell/PatternRule';

/** The reader. */
export function StoryScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { state, reload } = useStory(slug);
  const { light } = useApp().theme;

  const story = state.status === 'ready' ? state.data : null;
  return (
    <View style={{ flex: 1, backgroundColor: light.background }}>
      {story ? (
        // A new key per story, so "Next story" starts at the top with fresh state.
        <Reader key={story.slug} story={story} offline={state.status === 'ready' && state.offline} />
      ) : (
        <>
          <ScreenHeader fallback="/stories" />
          {state.status === 'loading' ? (
            <Notice loading />
          ) : state.status === 'not-connected' ? (
            <Notice title="Not connected yet" body="This build has no content server settings." />
          ) : state.status === 'error' ? (
            <Notice
              title="Not saved on this device yet"
              body="A story is kept on your device after you open it once. This one needs a connection the first time."
              onRetry={reload}
            />
          ) : (
            <Notice title="Story not found" body="It may have been moved or unpublished." />
          )}
        </>
      )}
    </View>
  );
}

function Reader({ story, offline }: { story: StoryPage; offline: boolean }) {
  const app = useApp();
  const { light, fonts } = app.theme;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [size, nextSize] = useTextSize();
  const stories = useSavedStories();
  const quotes = useSavedQuotes();
  const [marks, setMark] = useReadingMarks();
  const siblings = useCollectionStories(story.collection_slug);

  const blocks = story.blocks ?? [];
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  // Keep the images of an opened story on the device, so it reads offline.
  useEffect(() => {
    const urls = blocks.flatMap((b) => (b.type === 'image' ? [mediaUrl(app.backend.mediaBaseUrl, b.image_key)] : [])).filter((u): u is string => !!u);
    if (urls.length > 0) void Image.prefetch(urls).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [story.slug]);

  // Reading position: restored once when the story is laid out, saved as the reader scrolls.
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const layout = useRef({ content: 0, viewport: 0 });
  const startAt = useRef(marks[story.slug]?.done ? 0 : (marks[story.slug]?.position ?? 0));
  const restored = useRef(false);
  const latest = useRef({ position: startAt.current, done: marks[story.slug]?.done ?? false, saved: 0 });

  const save = useCallback(() => {
    latest.current.saved = Date.now();
    setMark(story.slug, {
      id: story.id,
      title: story.title,
      collectionSlug: story.collection_slug,
      position: latest.current.position,
      done: latest.current.done,
      at: Date.now(),
    });
  }, [setMark, story.collection_slug, story.id, story.slug, story.title]);
  const saveRef = useRef(save);
  saveRef.current = save;
  useEffect(() => () => saveRef.current(), []);

  const measure = useCallback(() => {
    const { content, viewport } = layout.current;
    if (restored.current || !content || !viewport) return;
    const room = content - viewport;
    if (startAt.current <= 0.02) {
      restored.current = true;
    } else if (room > 0) {
      // The page grows as text and images are laid out; wait until there is somewhere to scroll to.
      restored.current = true;
      scroll.current?.scrollTo({ y: startAt.current * room, animated: false });
    }
  }, []);

  // A story that fits on one screen never scrolls, so it counts as read once it has been open a moment.
  useEffect(() => {
    const timer = setTimeout(() => {
      const { content, viewport } = layout.current;
      if (!content || !viewport || content > viewport || story.is_locked) return;
      latest.current = { ...latest.current, position: 1, done: true };
      noteStoryFinished();
      setProgress(1);
      saveRef.current();
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  // A locked story shows only its opening, so reaching the end is not finishing it.
  const locked = useRef(story.is_locked === true);
  locked.current = story.is_locked === true;
  const onScroll = useCallback((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
    const room = contentSize.height - layoutMeasurement.height;
    if (room <= 0 || !restored.current) return;
    const position = Math.min(1, Math.max(0, contentOffset.y / room));
    latest.current.position = position;
    if (position >= 0.97 && !locked.current) {
      latest.current.done = true;
      noteStoryFinished();
    }
    setProgress(position);
    if (Date.now() - latest.current.saved > 1500) saveRef.current();
  }, []);

  const flash = (text: string) => {
    setNote(text);
    setTimeout(() => setNote(null), 1800);
  };

  const people = story.tags.filter((tag) => tag.type === 'person');
  const proverbs = story.proverbs ?? [];
  const selectedBlock = blocks.find((b) => b.id === selected);
  const quoteText = selectedBlock && selectedBlock.type !== 'image' ? plainText(selectedBlock.text) : '';
  const [quoteSheet, setQuoteSheet] = useState(false);
  const quoteLink = shareLink(app.backend.shareBaseUrl, 'story', story.slug);
  const quoteMessage = `“${quoteText}”\n\n${story.title}, ${app.name}${quoteLink ? `\n${quoteLink}` : ''}`;
  const shareQuote = () => setQuoteSheet(true);

  const list = siblings.state.status === 'ready' ? siblings.state.data : [];
  const next = list[list.findIndex((s) => s.slug === story.slug) + 1];
  const body = { regular: fonts.body, bold: fonts.bodyBold, italic: fonts.bodyItalic };
  const isSaved = stories.isSaved(story.slug);

  return (
    <View style={{ flex: 1 }}>
      <ScreenHeader
        title={story.collection_title}
        fallback={story.collection_slug ? `/collection/${story.collection_slug}` : '/stories'}
        right={
          <>
            <HeaderButton icon="text" label={`Text size. Now ${size} points. Tap to change.`} onPress={nextSize} />
            <HeaderButton
              icon={isSaved ? 'bookmark' : 'bookmark-outline'}
              label={isSaved ? 'Remove from saved' : 'Save story'}
              active={isSaved}
              onPress={() => stories.toggle({ id: story.id, slug: story.slug, title: story.title, collectionTitle: story.collection_title })}
            />
          </>
        }
      />
      <View style={[styles.rail, { backgroundColor: light.border }]} accessibilityRole="progressbar" accessibilityLabel="How far through the story you are" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
        <View style={[styles.railFill, { backgroundColor: light.emphasis, width: `${progress * 100}%` }]} testID="progress-rail" />
      </View>
      {offline ? <OfflineBanner /> : null}

      <ScrollView
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={64}
        onLayout={(e) => {
          layout.current.viewport = e.nativeEvent.layout.height;
          measure();
        }}
        onContentSizeChange={(_, height) => {
          layout.current.content = height;
          measure();
        }}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 96 }]}
        testID="story-reader"
      >
        <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{story.pillar_name.toUpperCase()}</Text>
        <Text style={[styles.title, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
          {story.title}
        </Text>
        <Text style={[styles.meta, { color: light.textMuted, fontFamily: fonts.ui }]}>
          {[story.reading_minutes ? `${story.reading_minutes} min read` : null, ...story.tags.map((tag) => tag.name)].filter(Boolean).join('  ·  ')}
        </Text>
        <View style={styles.rule}>
          <PatternRule colors={[light.accent, light.emphasis]} count={7} />
        </View>

        {story.blocks === null ? (
          <Text style={[styles.locked, { color: light.textMuted, fontFamily: fonts.ui }]}>The text of this story is not available.</Text>
        ) : (
          blocks.map((block) => (
            <Block
              key={block.id}
              block={block}
              size={size}
              body={body}
              selected={selected === block.id}
              saved={quotes.isSaved(story.slug, block.id)}
              onPress={() => setSelected(selected === block.id ? null : block.id)}
            />
          ))
        )}
        {story.is_locked ? (
          <LockedCard
            title="The rest of this story comes with a subscription"
            body="The first story of every collection and the story of the day are free."
            testID="story-locked"
          />
        ) : null}

        {story.short ? (
          <Pressable
            disabled={offline}
            onPress={() => router.push(`/short/${story.short!.slug}`)}
            style={[styles.short, { backgroundColor: light.accent, opacity: offline ? 0.6 : 1 }]}
            accessibilityRole="button"
            accessibilityLabel={offline ? `Watch the Short: ${story.short.title}. Needs a connection.` : `Watch the Short: ${story.short.title}`}
            testID="linked-short"
          >
            <Image source={mediaUrl(app.backend.mediaBaseUrl, story.short.poster_key)} style={styles.shortPoster} contentFit="cover" accessible={false} accessibilityLabel="" />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.kicker, { color: app.theme.dark.accent, fontFamily: fonts.uiBold }]}>WATCH THE SHORT</Text>
              <Text numberOfLines={2} style={[styles.shortTitle, { color: app.theme.dark.text, fontFamily: fonts.display }]}>
                {story.short.title}
              </Text>
              <Text style={{ color: app.theme.dark.textMuted, fontFamily: fonts.ui, fontSize: 12 }}>
                {offline ? 'Needs a connection' : `${Math.max(1, Math.round(story.short.duration_ms / 1000))} seconds`}
              </Text>
            </View>
            <Ionicons name={offline ? 'cloud-offline-outline' : 'play-circle'} size={34} color={app.theme.dark.text} />
          </Pressable>
        ) : null}

        {people.length > 0 || proverbs.length > 0 ? (
          <View style={[styles.section, { borderTopColor: light.border }]}>
            <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
              In this story
            </Text>
            {people.map((person) => (
              <Pressable
                key={person.slug}
                onPress={() => router.push(`/person/${person.slug}`)}
                style={[styles.related, { backgroundColor: light.surface, borderColor: light.border }]}
                accessibilityRole="button"
                testID={`story-person-${person.slug}`}
              >
                <Ionicons name="person-outline" size={20} color={light.emphasis} />
                <Text style={[styles.relatedText, { color: light.text, fontFamily: fonts.uiBold }]}>{person.name}</Text>
                <Ionicons name="chevron-forward" size={18} color={light.accent} />
              </Pressable>
            ))}
            {proverbs.map((proverb) => (
              <Pressable
                key={proverb.slug}
                onPress={() => router.push(`/proverb/${proverb.slug}`)}
                style={[styles.related, { backgroundColor: light.surface, borderColor: light.border }]}
                accessibilityRole="button"
                testID={`story-proverb-${proverb.slug}`}
              >
                <Ionicons name="chatbubble-ellipses-outline" size={20} color={light.emphasis} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.relatedText, { color: light.text, fontFamily: fonts.bodyItalic }]}>{proverb.original_text}</Text>
                  <Text style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: 13 }}>{proverb.translation}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={light.accent} />
              </Pressable>
            ))}
          </View>
        ) : null}

        <View style={[styles.section, { borderTopColor: light.border }]}>
          <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
            Sources
          </Text>
          <SourceList sources={story.sources} palette={light} fonts={fonts} />
        </View>

        {next ? (
          <Pressable
            onPress={() => router.replace(`/story/${next.slug}`)}
            style={[styles.next, { borderColor: light.accent }]}
            accessibilityRole="button"
            accessibilityLabel={`Next story: ${next.title}`}
            testID="next-story"
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>NEXT STORY</Text>
              <Text style={[styles.nextTitle, { color: light.accent, fontFamily: fonts.display }]}>{next.title}</Text>
            </View>
            <Ionicons name="arrow-forward" size={24} color={light.accent} />
          </Pressable>
        ) : null}
      </ScrollView>

      {quoteText ? (
        <ShareSheet
          visible={quoteSheet}
          onClose={() => setQuoteSheet(false)}
          content={{ kicker: story.pillar_name ?? '', text: `“${quoteText}”`, credit: story.title }}
          message={quoteMessage}
        />
      ) : null}
      {selectedBlock && quoteText ? (
        <View style={[styles.actions, { backgroundColor: light.accent, bottom: insets.bottom + 16 }]} testID="quote-actions">
          <ActionButton
            icon={quotes.isSaved(story.slug, selectedBlock.id) ? 'bookmark' : 'bookmark-outline'}
            label={quotes.isSaved(story.slug, selectedBlock.id) ? 'Saved' : 'Save quote'}
            onPress={() => {
              const was = quotes.isSaved(story.slug, selectedBlock.id);
              quotes.toggle({ storyId: story.id, storySlug: story.slug, storyTitle: story.title, blockId: selectedBlock.id, text: quoteText });
              flash(was ? 'Removed' : 'Saved to your profile');
            }}
          />
          <ActionButton icon="share-outline" label="Share" onPress={() => void shareQuote()} />
          <ActionButton icon="close" label="Close" onPress={() => setSelected(null)} />
        </View>
      ) : null}
      {note ? (
        <View style={[styles.note, { backgroundColor: light.text, bottom: insets.bottom + 84 }]} accessibilityRole="alert">
          <Text style={{ color: light.background, fontFamily: fonts.ui, fontSize: 13 }}>{note}</Text>
        </View>
      ) : null}
    </View>
  );
}

function ActionButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { dark, fonts } = useApp().theme;
  return (
    <Pressable onPress={onPress} style={styles.action} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={19} color={dark.text} />
      <Text style={{ color: dark.text, fontFamily: fonts.uiBold, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
}

function Block({
  block,
  size,
  body,
  selected,
  saved,
  onPress,
}: {
  block: StoryBlock;
  size: number;
  body: { regular: string; bold: string; italic: string };
  selected: boolean;
  saved: boolean;
  onPress: () => void;
}) {
  const app = useApp();
  const { light, fonts } = app.theme;

  if (block.type === 'image') {
    const credit = [block.is_illustration ? 'Illustration' : null, block.credit].filter(Boolean).join('. ');
    return (
      <View style={styles.figure}>
        <Image
          source={mediaUrl(app.backend.mediaBaseUrl, block.image_key)}
          style={{ width: '100%', aspectRatio: block.width / block.height, borderRadius: 6, backgroundColor: light.border }}
          contentFit="cover"
          accessibilityLabel={block.alt}
        />
        {block.caption ? <Text style={[styles.caption, { color: light.text, fontFamily: fonts.ui }]}>{block.caption}</Text> : null}
        {credit ? <Text style={[styles.credit, { color: light.textMuted, fontFamily: fonts.ui }]}>{credit}</Text> : null}
      </View>
    );
  }

  if (block.type === 'heading') {
    return (
      <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display, fontSize: size + 6, lineHeight: (size + 6) * 1.3 }]} accessibilityRole="header">
        {block.text}
      </Text>
    );
  }

  const quote = block.type === 'quote';
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.paragraph,
        quote ? { borderLeftWidth: 3, borderLeftColor: light.emphasis, paddingLeft: 14 } : null,
        selected ? { backgroundColor: light.border } : null,
      ]}
      accessibilityHint="Tap to save or share this paragraph"
      testID={`block-${block.id}`}
    >
      <RichText
        text={block.text}
        fonts={quote ? { ...body, regular: body.italic } : body}
        style={{ color: light.text, fontSize: quote ? size + 1 : size, lineHeight: size * 1.62 }}
      />
      {saved ? <Ionicons name="bookmark" size={13} color={light.emphasis} style={styles.savedMark} accessibilityLabel="Saved quote" /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  rail: { height: 3 },
  railFill: { height: 3 },
  content: { paddingHorizontal: 20, paddingTop: 20 },
  kicker: { fontSize: 11, letterSpacing: 1.4 },
  title: { fontSize: 34, lineHeight: 41, marginTop: 8 },
  meta: { fontSize: 13, lineHeight: 19, marginTop: 10 },
  rule: { marginTop: 18, marginBottom: 14 },
  locked: { fontSize: 15, lineHeight: 22, marginVertical: 24 },
  paragraph: { marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 6 },
  savedMark: { position: 'absolute', right: 0, top: 10 },
  heading: { marginTop: 22, marginBottom: 4 },
  figure: { marginVertical: 14, gap: 6 },
  caption: { fontSize: 13, lineHeight: 19 },
  credit: { fontSize: 12, lineHeight: 17 },
  short: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 12, borderRadius: 14, marginTop: 28 },
  shortPoster: { width: 54, height: 96, borderRadius: 8 },
  shortTitle: { fontSize: 19, lineHeight: 24 },
  section: { marginTop: 32, paddingTop: 22, borderTopWidth: 1, gap: 14 },
  related: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, borderWidth: 1 },
  relatedText: { flex: 1, fontSize: 16, lineHeight: 23 },
  sectionTitle: { fontSize: 22 },
  next: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 32, padding: 18, borderRadius: 14, borderWidth: 1 },
  nextTitle: { fontSize: 22, lineHeight: 28 },
  actions: { position: 'absolute', alignSelf: 'center', flexDirection: 'row', borderRadius: 26, paddingHorizontal: 6 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 7, height: 52, paddingHorizontal: 14 },
  note: { position: 'absolute', alignSelf: 'center', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 16 },
});
