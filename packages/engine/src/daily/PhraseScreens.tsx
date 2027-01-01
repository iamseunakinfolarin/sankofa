import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArchiveLock } from '../subscription/Locked';
import { useApp } from '../config/app';
import { usePhrase, usePhrases } from '../data/daily';
import { ItemActions, LanguageFilter, LoadedScreen, PlayButton } from './parts';
import { useRecordings } from './usePhraseAudio';

/** Every phrase, with a filter by language. Each can be played from the list. */
export function PhrasesScreen() {
  const { light, fonts } = useApp().theme;
  const router = useRouter();
  const { state, reload } = usePhrases();
  const [language, setLanguage] = useState<string | null>(null);
  const audio = useRecordings();
  return (
    <LoadedScreen
      title="Explore"
      fallback="/explore"
      what="The phrases list"
      state={state}
      reload={reload}
      isEmpty={(list) => list.length === 0}
      emptyTitle="No phrases yet"
      emptyBody="Published phrases will appear here."
    >
      {(list) => (
        <ScrollView contentContainerStyle={styles.list} testID="phrases">
          <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
            Phrases
          </Text>
          <LanguageFilter items={list} selected={language} onSelect={setLanguage} />
          {list
            .filter((p) => !language || p.language_code === language)
            .map((phrase) => (
              <View key={phrase.id} style={[styles.row, { borderTopColor: light.border }]}>
                <PlayButton
                  playing={audio.playing === phrase.audio_key}
                  onPress={() => audio.play(phrase.audio_key)}
                  label={`Play ${phrase.original_text}`}
                  size={44}
                  testID={`play-${phrase.slug}`}
                />
                <Pressable
                  onPress={() => router.push(`/phrase/${phrase.slug}`)}
                  style={styles.rowText}
                  accessibilityRole="button"
                  testID={`phrase-row-${phrase.slug}`}
                >
                  <Text style={[styles.rowOriginal, { color: light.text, fontFamily: fonts.bodyBold }]}>{phrase.original_text}</Text>
                  <Text style={[styles.rowTranslation, { color: light.textMuted, fontFamily: fonts.ui }]}>{phrase.literal_translation}</Text>
                  <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>
                    {audio.failed === phrase.audio_key ? 'NEEDS A CONNECTION THE FIRST TIME' : phrase.language_name.toUpperCase()}
                  </Text>
                </Pressable>
              </View>
            ))}
          <ArchiveLock todays="Today's phrase" rest="The full archive of phrases" />
        </ScrollView>
      )}
    </LoadedScreen>
  );
}

/** One phrase: how it sounds, what it says word for word, and when you would use it. */
export function PhraseScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { light, fonts } = useApp().theme;
  const { state, reload } = usePhrase(slug);
  const audio = useRecordings();
  return (
    <LoadedScreen
      title="Phrases"
      fallback="/phrases"
      what="This phrase"
      state={state}
      reload={reload}
      isEmpty={(phrase) => phrase === null}
      paid
      emptyTitle="Phrase not found"
      emptyBody="It may have been removed."
    >
      {(found) => {
        const phrase = found!;
        const playing = audio.playing === phrase.audio_key;
        return (
          <ScrollView contentContainerStyle={styles.page} testID="phrase">
            <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{phrase.language_name.toUpperCase()}</Text>
            <Text style={[styles.original, { color: light.accent, fontFamily: fonts.bodyBold }]} accessibilityRole="header">
              {phrase.original_text}
            </Text>
            <Pressable
              onPress={() => audio.play(phrase.audio_key)}
              style={[styles.sayIt, { backgroundColor: light.accent }]}
              accessibilityRole="button"
              accessibilityLabel="Say it"
              accessibilityState={{ busy: playing }}
              testID="say-it"
            >
              {playing ? <ActivityIndicator color={light.background} size="small" /> : <Ionicons name="volume-high" size={22} color={light.background} />}
              <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 17 }}>{playing ? 'Playing' : 'Say it'}</Text>
            </Pressable>
            {audio.failed === phrase.audio_key ? (
              <Text style={{ color: light.emphasis, fontFamily: fonts.ui, fontSize: 14 }} accessibilityRole="alert">
                The recording needs a connection the first time you play it.
              </Text>
            ) : null}
            <Text style={[styles.credit, { color: light.textMuted, fontFamily: fonts.ui }]}>Spoken by {phrase.speaker_credit}</Text>

            <View style={[styles.section, { borderTopColor: light.border }]}>
              <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>Word for word</Text>
              <Text style={[styles.body, { color: light.text, fontFamily: fonts.body }]}>{phrase.literal_translation}</Text>
            </View>
            {phrase.usage_note ? (
              <View style={[styles.section, { borderTopColor: light.border }]}>
                <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>When to say it</Text>
                <Text style={[styles.body, { color: light.text, fontFamily: fonts.body }]}>{phrase.usage_note}</Text>
              </View>
            ) : null}
            <ItemActions
              item={{ type: 'phrase', id: phrase.id, slug: phrase.slug, text: phrase.original_text, detail: phrase.literal_translation }}
              shareMessage={`${phrase.original_text} (${phrase.language_name})\n${phrase.literal_translation}`}
              card={{ kicker: phrase.language_name, text: phrase.original_text, second: phrase.literal_translation }}
            />
          </ScrollView>
        );
      }}
    </LoadedScreen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 48 },
  heading: { fontSize: 32, lineHeight: 38, paddingHorizontal: 20, paddingTop: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 16, borderTopWidth: 1 },
  rowText: { flex: 1, gap: 4 },
  rowOriginal: { fontSize: 19, lineHeight: 26 },
  rowTranslation: { fontSize: 14, lineHeight: 20 },
  kicker: { fontSize: 11, letterSpacing: 1.2 },
  page: { padding: 22, paddingBottom: 56, gap: 14 },
  original: { fontSize: 34, lineHeight: 44 },
  sayIt: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 10, paddingHorizontal: 24, height: 52, borderRadius: 26 },
  credit: { fontSize: 13 },
  section: { marginTop: 10, paddingTop: 18, borderTopWidth: 1, gap: 8 },
  sectionTitle: { fontSize: 21 },
  body: { fontSize: 17, lineHeight: 27 },
});
