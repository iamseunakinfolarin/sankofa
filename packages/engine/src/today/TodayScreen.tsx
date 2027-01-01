import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import { lifeDates, type Phrase } from '../data/daily';
import { useTodayCards, type TodayCards } from '../data/today';
import { ItemActions, PlayButton } from '../daily/parts';
import { useRecordings } from '../daily/usePhraseAudio';
import { dayTitle, useFavoriteLanguage, useOpenedCards, useStreak, useToday } from '../device/day';
import { Notice, OfflineBanner } from '../shared/Notice';
import { citation } from '../shared/SourceList';

type Kind = 'story' | 'proverb' | 'phrase' | 'person' | 'fact';

const CARDS: { kind: Kind; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { kind: 'story', label: 'Story of the day', icon: 'book-outline' },
  { kind: 'proverb', label: 'Proverb of the day', icon: 'chatbubble-ellipses-outline' },
  { kind: 'phrase', label: 'Phrase of the day', icon: 'volume-high-outline' },
  { kind: 'person', label: 'Great African', icon: 'person-outline' },
  { kind: 'fact', label: 'Did you know', icon: 'bulb-outline' },
];

const has = (cards: TodayCards, kind: Kind) => (kind === 'story' ? cards.story !== null || cards.short !== null : cards[kind] !== null);

/** The Today tab: the day's five cards, opened one at a time with a tap. */
export function TodayScreen() {
  const { light, fonts } = useApp().theme;
  const day = useToday();
  const { state, reload } = useTodayCards(day);
  const [opened, open] = useOpenedCards(day);
  const streak = useStreak();
  const cards = state.status === 'ready' ? state.data : null;
  const shown = cards ? CARDS.filter((card) => has(cards, card.kind)) : [];

  return (
    <View style={{ flex: 1, backgroundColor: light.background }}>
      {state.status === 'ready' && state.offline ? <OfflineBanner /> : null}
      <ScrollView contentContainerStyle={styles.content} testID="today">
        <Text style={[styles.date, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header" testID="today-date">
          {dayTitle(day)}
        </Text>
        {streak.total > 0 ? (
          // Stated plainly, with no reward for a long run and no warning about a short one.
          <Text style={[styles.streak, { color: light.textMuted, fontFamily: fonts.ui }]} testID="today-streak">
            {[streak.run > 1 ? `${streak.run} days in a row` : null, `${streak.total} ${streak.total === 1 ? 'day' : 'days'} opened`]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}

        {state.status === 'loading' ? (
          <Notice loading />
        ) : state.status === 'not-connected' ? (
          <Notice title="Not connected yet" body="This build has no content server settings." />
        ) : state.status === 'error' ? (
          <Notice title="Not saved on this device yet" body="Today's cards need a connection the first time you open them." onRetry={reload} />
        ) : shown.length === 0 ? (
          <Notice title="Nothing for today yet" body="Today's story, proverb and phrase will appear here." />
        ) : (
          shown.map((card) =>
            opened.includes(card.kind) ? (
              <View key={card.kind} style={[styles.card, { backgroundColor: light.surface, borderColor: light.border }]} testID={`today-${card.kind}`}>
                <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{card.label.toUpperCase()}</Text>
                <CardBody kind={card.kind} cards={cards!} />
              </View>
            ) : (
              <Pressable
                key={card.kind}
                onPress={() => open(card.kind)}
                style={[styles.closed, { backgroundColor: light.surface, borderColor: light.border }]}
                accessibilityRole="button"
                accessibilityLabel={`${card.label}. Tap to open.`}
                testID={`open-${card.kind}`}
              >
                <Ionicons name={card.icon} size={24} color={light.emphasis} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[styles.closedTitle, { color: light.accent, fontFamily: fonts.display }]}>{card.label}</Text>
                  <Text style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: 13 }}>Tap to open</Text>
                </View>
                <Ionicons name="chevron-down" size={20} color={light.accent} />
              </Pressable>
            ),
          )
        )}
      </ScrollView>
    </View>
  );
}

function CardBody({ kind, cards }: { kind: Kind; cards: TodayCards }) {
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const audio = useRecordings();
  const title = { color: light.accent, fontFamily: fonts.display };
  const body = { color: light.text, fontFamily: fonts.body };
  const muted = { color: light.textMuted, fontFamily: fonts.ui };

  if (kind === 'story') {
    const { story, short } = cards;
    if (story) {
      return (
        <>
          <Text style={[styles.title, title]}>{story.title}</Text>
          {story.summary ? <Text style={[styles.body, body]}>{story.summary}</Text> : null}
          <Text style={[styles.meta, muted]}>
            {[story.pillar_name, story.reading_minutes ? `${story.reading_minutes} min read` : null].filter(Boolean).join(' · ')}
          </Text>
          <Go label="Read the story" icon="book-outline" onPress={() => router.push(`/story/${story.slug}`)} testID="today-story-go" />
        </>
      );
    }
    const poster = mediaUrl(app.backend.mediaBaseUrl, short!.poster_key);
    return (
      <>
        <View style={styles.mediaRow}>
          {poster ? <Image source={poster} style={styles.poster} contentFit="cover" accessible={false} accessibilityLabel="" /> : null}
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.title, title]}>{short!.title}</Text>
            {short!.description ? <Text style={[styles.meta, muted]}>{short!.description}</Text> : null}
            <Text style={[styles.meta, muted]}>{short!.pillar_name}</Text>
          </View>
        </View>
        <Go label="Watch" icon="play" onPress={() => router.push(`/short/${short!.slug}?today=1`)} testID="today-story-go" />
      </>
    );
  }

  if (kind === 'proverb') {
    const proverb = cards.proverb!;
    return (
      <>
        <Text style={[styles.original, { color: light.accent, fontFamily: fonts.bodyItalic }]}>{proverb.original_text}</Text>
        <Text style={[styles.body, body]}>{proverb.translation}</Text>
        <Text style={[styles.meta, muted]}>
          {proverb.language_name} proverb · {proverb.people_group}
        </Text>
        {proverb.audio_key ? (
          <View style={styles.listen}>
            <PlayButton playing={audio.playing === proverb.audio_key} onPress={() => audio.play(proverb.audio_key!)} label="Listen" size={40} testID="today-proverb-listen" />
            <Text style={[styles.meta, muted]}>Listen</Text>
          </View>
        ) : null}
        {proverb.meaning ? <Part heading="What it means" text={proverb.meaning} /> : null}
        {proverb.story_text ? <Part heading="The story behind it" text={proverb.story_text} /> : null}
        <ItemActions
          item={{ type: 'proverb', id: proverb.id, slug: proverb.slug, text: proverb.original_text, detail: proverb.translation }}
          shareMessage={`${proverb.original_text}\n${proverb.translation}\n(${proverb.language_name} proverb, ${proverb.people_group})`}
        />
      </>
    );
  }

  if (kind === 'phrase') return <PhraseCard cards={cards} audio={audio} />;

  if (kind === 'person') {
    const person = cards.person!;
    const portrait = mediaUrl(app.backend.mediaBaseUrl, person.portrait_key);
    return (
      <>
        <View style={styles.mediaRow}>
          {portrait ? (
            <Image source={portrait} style={styles.portrait} contentFit="cover" accessibilityLabel={`Portrait of ${person.name}`} />
          ) : (
            <View style={[styles.portrait, styles.noPortrait, { backgroundColor: light.border }]}>
              <Ionicons name="person-outline" size={36} color={light.textMuted} />
            </View>
          )}
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={[styles.title, title]}>{person.name}</Text>
            <Text style={[styles.meta, muted]}>{[person.country_name, lifeDates(person)].filter(Boolean).join(' · ')}</Text>
            {person.summary ? <Text style={[styles.body, body]}>{person.summary}</Text> : null}
          </View>
        </View>
        {portrait && person.portrait_credit ? <Text style={[styles.credit, muted]}>{person.portrait_credit}</Text> : null}
        <Go label="Read their story" icon="person-outline" onPress={() => router.push(`/person/${person.slug}`)} testID="today-person-go" />
      </>
    );
  }

  const fact = cards.fact!;
  return (
    <>
      <Text style={[styles.fact, body]}>{fact.text}</Text>
      {fact.sources.map((source, i) => (
        <Text key={i} style={[styles.credit, muted]}>
          Source: {[source.title, citation(source)].filter(Boolean).join(', ')}
        </Text>
      ))}
      {fact.story_slug ? (
        <Text
          onPress={() => router.push(`/story/${fact.story_slug}`)}
          style={{ color: light.accent, fontFamily: fonts.uiBold, fontSize: 14, lineHeight: 20 }}
          accessibilityRole="link"
          testID="today-fact-story"
        >
          Read the story: {fact.story_title}
        </Text>
      ) : null}
      <ItemActions item={{ type: 'fact', id: fact.id, slug: fact.slug, text: fact.text, detail: null }} shareMessage={`Did you know? ${fact.text}`} />
    </>
  );
}

/**
 * The day's phrase. A reader with a favorite language sees that language's
 * phrase first, and the scheduled one is a tap below: nothing is hidden.
 */
function PhraseCard({ cards, audio }: { cards: TodayCards; audio: ReturnType<typeof useRecordings> }) {
  const { light, fonts } = useApp().theme;
  const [favorite] = useFavoriteLanguage();
  const [showOther, setShowOther] = useState(false);
  const scheduled = cards.phrase!;
  const mine = favorite ? cards.phrases_by_language[favorite] : undefined;
  const first = mine && mine.slug !== scheduled.slug && mine.language_code !== scheduled.language_code ? mine : scheduled;
  const other = first === scheduled ? null : scheduled;
  return (
    <>
      <OnePhrase phrase={first} audio={audio} testID="today-say-it" />
      {other ? (
        <View style={[styles.also, { borderTopColor: light.border }]}>
          <Pressable onPress={() => setShowOther(!showOther)} style={styles.alsoRow} accessibilityRole="button" accessibilityState={{ expanded: showOther }} testID="today-also">
            <Text style={{ color: light.accent, fontFamily: fonts.uiBold, fontSize: 14, flex: 1 }}>Also today: {other.language_name}</Text>
            <Ionicons name={showOther ? 'chevron-up' : 'chevron-down'} size={18} color={light.accent} />
          </Pressable>
          {showOther ? <OnePhrase phrase={other} audio={audio} testID="today-say-it-other" /> : null}
        </View>
      ) : null}
    </>
  );
}

function OnePhrase({ phrase, audio, testID }: { phrase: Phrase; audio: ReturnType<typeof useRecordings>; testID: string }) {
  const { light, fonts } = useApp().theme;
  const playing = audio.playing === phrase.audio_key;
  return (
    <View style={{ gap: 10 }} testID={`today-phrase-${phrase.slug}`}>
      <Text style={[styles.meta, { color: light.textMuted, fontFamily: fonts.ui }]}>{phrase.language_name}</Text>
      <Text style={[styles.original, { color: light.accent, fontFamily: fonts.bodyBold }]}>{phrase.original_text}</Text>
      <Pressable
        onPress={() => audio.play(phrase.audio_key)}
        style={[styles.go, { backgroundColor: light.accent }]}
        accessibilityRole="button"
        accessibilityLabel="Say it"
        accessibilityState={{ busy: playing }}
        testID={testID}
      >
        {playing ? <ActivityIndicator color={light.background} size="small" /> : <Ionicons name="volume-high" size={20} color={light.background} />}
        <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 16 }}>{playing ? 'Playing' : 'Say it'}</Text>
      </Pressable>
      {audio.failed === phrase.audio_key ? (
        <Text style={{ color: light.emphasis, fontFamily: fonts.ui, fontSize: 14 }} accessibilityRole="alert">
          The recording needs a connection the first time you play it.
        </Text>
      ) : null}
      <Text style={[styles.credit, { color: light.textMuted, fontFamily: fonts.ui }]}>Spoken by {phrase.speaker_credit}</Text>
      <Part heading="Word for word" text={phrase.literal_translation} />
      {phrase.usage_note ? <Part heading="When to say it" text={phrase.usage_note} /> : null}
      <ItemActions
        item={{ type: 'phrase', id: phrase.id, slug: phrase.slug, text: phrase.original_text, detail: phrase.literal_translation }}
        shareMessage={`${phrase.original_text} (${phrase.language_name})\n${phrase.literal_translation}`}
      />
    </View>
  );
}

function Part({ heading, text }: { heading: string; text: string }) {
  const { light, fonts } = useApp().theme;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: light.accent, fontFamily: fonts.display, fontSize: 17, lineHeight: 22 }}>{heading}</Text>
      <Text style={[styles.body, { color: light.text, fontFamily: fonts.body }]}>{text}</Text>
    </View>
  );
}

function Go({ label, icon, onPress, testID }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void; testID: string }): ReactNode {
  const { light, fonts } = useApp().theme;
  return (
    <Pressable onPress={onPress} style={[styles.go, { backgroundColor: light.accent }]} accessibilityRole="button" testID={testID}>
      <Ionicons name={icon} size={18} color={light.background} />
      <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 16 }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 4, paddingBottom: 48, gap: 14 },
  date: { fontSize: 30, lineHeight: 36 },
  streak: { fontSize: 13, lineHeight: 18, marginTop: -8 },
  closed: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 14, borderWidth: 1 },
  closedTitle: { fontSize: 20, lineHeight: 26 },
  card: { padding: 18, borderRadius: 14, borderWidth: 1, gap: 12 },
  kicker: { fontSize: 11, letterSpacing: 1.3 },
  title: { fontSize: 24, lineHeight: 30 },
  original: { fontSize: 23, lineHeight: 33 },
  body: { fontSize: 16, lineHeight: 25 },
  fact: { fontSize: 19, lineHeight: 29 },
  meta: { fontSize: 13, lineHeight: 18 },
  credit: { fontSize: 12, lineHeight: 17 },
  mediaRow: { flexDirection: 'row', gap: 14 },
  poster: { width: 84, height: 149, borderRadius: 10 },
  portrait: { width: 96, height: 120, borderRadius: 10 },
  noPortrait: { alignItems: 'center', justifyContent: 'center' },
  listen: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  go: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, borderRadius: 23, alignSelf: 'flex-start', paddingHorizontal: 22 },
  also: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, gap: 12 },
  alsoRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
});
