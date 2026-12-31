import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { useFacts } from '../data/daily';
import { citation } from '../shared/SourceList';
import { ItemActions, LoadedScreen } from './parts';

/** Did you know: short facts, each with its source and, when there is one, the story that tells more. */
export function FactsScreen() {
  const { light, fonts } = useApp().theme;
  const router = useRouter();
  const { state, reload } = useFacts();
  return (
    <LoadedScreen
      title="Explore"
      fallback="/explore"
      what="The facts list"
      state={state}
      reload={reload}
      isEmpty={(list) => list.length === 0}
      emptyTitle="No facts yet"
      emptyBody="Published facts will appear here."
    >
      {(list) => (
        <ScrollView contentContainerStyle={styles.list} testID="facts">
          <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
            Did you know
          </Text>
          {list.map((fact) => (
            <View key={fact.id} style={[styles.card, { backgroundColor: light.surface, borderColor: light.border }]} testID={`fact-${fact.slug}`}>
              <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{fact.pillar_name.toUpperCase()}</Text>
              <Text style={[styles.text, { color: light.text, fontFamily: fonts.body }]}>{fact.text}</Text>
              {fact.sources.map((source, i) => (
                <Text key={i} style={[styles.source, { color: light.textMuted, fontFamily: fonts.ui }]}>
                  Source: {[source.title, citation(source)].filter(Boolean).join(', ')}
                </Text>
              ))}
              {fact.story_slug ? (
                <Text
                  onPress={() => router.push(`/story/${fact.story_slug}`)}
                  style={[styles.storyLink, { color: light.accent, fontFamily: fonts.uiBold }]}
                  accessibilityRole="link"
                  testID={`fact-story-${fact.slug}`}
                >
                  Read the story: {fact.story_title}
                </Text>
              ) : null}
              <ItemActions item={{ type: 'fact', id: fact.id, slug: fact.slug, text: fact.text, detail: null }} shareMessage={`Did you know? ${fact.text}`} />
            </View>
          ))}
        </ScrollView>
      )}
    </LoadedScreen>
  );
}

const styles = StyleSheet.create({
  list: { padding: 20, paddingTop: 8, paddingBottom: 48, gap: 14 },
  heading: { fontSize: 32, lineHeight: 38 },
  card: { padding: 18, borderRadius: 14, borderWidth: 1, gap: 8 },
  kicker: { fontSize: 11, letterSpacing: 1.2 },
  text: { fontSize: 19, lineHeight: 29 },
  source: { fontSize: 12, lineHeight: 17 },
  storyLink: { fontSize: 14, lineHeight: 20, marginTop: 2 },
});
