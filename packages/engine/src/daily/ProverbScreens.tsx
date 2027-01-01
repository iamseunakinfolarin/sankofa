import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArchiveLock } from '../subscription/Locked';
import { useApp } from '../config/app';
import { useProverb, useProverbs, type Proverb } from '../data/daily';
import { SourceList } from '../shared/SourceList';
import { ItemActions, LanguageFilter, LoadedScreen, PlayButton } from './parts';
import { useRecordings } from './usePhraseAudio';

/** Credits the people and language a proverb comes from. */
export const proverbOrigin = (proverb: Pick<Proverb, 'people_group' | 'language_name'>) =>
  `${proverb.people_group} proverb · ${proverb.language_name}`;

/** Every proverb, with a filter by language. */
export function ProverbsScreen() {
  const { light, fonts } = useApp().theme;
  const router = useRouter();
  const { state, reload } = useProverbs();
  const [language, setLanguage] = useState<string | null>(null);
  return (
    <LoadedScreen
      title="Explore"
      fallback="/explore"
      what="The proverbs list"
      state={state}
      reload={reload}
      isEmpty={(list) => list.length === 0}
      emptyTitle="No proverbs yet"
      emptyBody="Published proverbs will appear here."
    >
      {(list) => (
        <ScrollView contentContainerStyle={styles.list} testID="proverbs">
          <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
            Proverbs
          </Text>
          <LanguageFilter items={list} selected={language} onSelect={setLanguage} />
          {list
            .filter((p) => !language || p.language_code === language)
            .map((proverb) => (
              <Pressable
                key={proverb.id}
                onPress={() => router.push(`/proverb/${proverb.slug}`)}
                style={[styles.row, { borderTopColor: light.border }]}
                accessibilityRole="button"
                testID={`proverb-row-${proverb.slug}`}
              >
                <Text style={[styles.rowOriginal, { color: light.text, fontFamily: fonts.bodyItalic }]}>{proverb.original_text}</Text>
                <Text style={[styles.rowTranslation, { color: light.textMuted, fontFamily: fonts.ui }]}>{proverb.translation}</Text>
                <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{proverbOrigin(proverb).toUpperCase()}</Text>
              </Pressable>
            ))}
          <ArchiveLock todays="Today's proverb" rest="The full archive of proverbs" />
        </ScrollView>
      )}
    </LoadedScreen>
  );
}

/** One proverb: the original, the translation, what it means and the story behind it. */
export function ProverbScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { light, fonts } = useApp().theme;
  const { state, reload } = useProverb(slug);
  const audio = useRecordings();
  return (
    <LoadedScreen
      title="Proverbs"
      fallback="/proverbs"
      what="This proverb"
      state={state}
      reload={reload}
      isEmpty={(proverb) => proverb === null}
      paid
      emptyTitle="Proverb not found"
      emptyBody="It may have been removed."
    >
      {(found) => {
        const proverb = found!;
        return (
          <ScrollView contentContainerStyle={styles.page} testID="proverb">
            <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{proverbOrigin(proverb).toUpperCase()}</Text>
            <Text style={[styles.original, { color: light.accent, fontFamily: fonts.bodyItalic }]} accessibilityRole="header">
              {proverb.original_text}
            </Text>
            {/* Shown only when a native speaker has recorded this proverb. */}
            {proverb.audio_key ? (
              <View style={styles.listen}>
                <PlayButton playing={audio.playing === proverb.audio_key} onPress={() => audio.play(proverb.audio_key!)} label="Listen" testID="proverb-listen" />
                <Text style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: 14 }}>
                  {audio.failed === proverb.audio_key ? 'Needs a connection the first time.' : 'Listen'}
                </Text>
              </View>
            ) : null}
            <Text style={[styles.translation, { color: light.text, fontFamily: fonts.body }]}>{proverb.translation}</Text>
            <ItemActions
              item={{ type: 'proverb', id: proverb.id, slug: proverb.slug, text: proverb.original_text, detail: proverb.translation }}
              shareMessage={`${proverb.original_text}\n“${proverb.translation}”\n${proverbOrigin(proverb)}`}
              card={{ kicker: proverbOrigin(proverb), text: proverb.original_text, second: proverb.translation }}
            />
            {proverb.meaning ? (
              <View style={[styles.section, { borderTopColor: light.border }]}>
                <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>What it means</Text>
                <Text style={[styles.body, { color: light.text, fontFamily: fonts.body }]}>{proverb.meaning}</Text>
              </View>
            ) : null}
            {proverb.story_text ? (
              <View style={[styles.section, { borderTopColor: light.border }]}>
                <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>The story behind it</Text>
                <Text style={[styles.body, { color: light.text, fontFamily: fonts.body }]}>{proverb.story_text}</Text>
              </View>
            ) : null}
            {proverb.sources.length > 0 ? (
              <View style={[styles.section, { borderTopColor: light.border }]}>
                <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>Sources</Text>
                <SourceList sources={proverb.sources} palette={light} fonts={fonts} />
              </View>
            ) : null}
          </ScrollView>
        );
      }}
    </LoadedScreen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 48 },
  heading: { fontSize: 32, lineHeight: 38, paddingHorizontal: 20, paddingTop: 8 },
  row: { paddingHorizontal: 20, paddingVertical: 18, borderTopWidth: 1, gap: 6 },
  rowOriginal: { fontSize: 19, lineHeight: 27 },
  rowTranslation: { fontSize: 14, lineHeight: 20 },
  kicker: { fontSize: 11, letterSpacing: 1.2 },
  page: { padding: 22, paddingBottom: 56, gap: 14 },
  original: { fontSize: 30, lineHeight: 41 },
  translation: { fontSize: 19, lineHeight: 29 },
  listen: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  section: { marginTop: 18, paddingTop: 20, borderTopWidth: 1, gap: 10 },
  sectionTitle: { fontSize: 21 },
  body: { fontSize: 17, lineHeight: 27 },
});
