import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { useSavedQuotes, useSavedStories } from '../device/reading';

/** Profile. For now it holds what the reader has saved; the rest arrives in later phases. */
export function ProfileScreen() {
  const { light, fonts } = useApp().theme;
  const router = useRouter();
  const { saved } = useSavedStories();
  const { quotes, toggle } = useSavedQuotes();
  const empty = saved.length === 0 && quotes.length === 0;

  return (
    <ScrollView style={{ backgroundColor: light.background }} contentContainerStyle={styles.content} testID="profile">
      <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
        Saved
      </Text>
      {empty ? (
        <Text style={[styles.body, { color: light.textMuted, fontFamily: fonts.ui }]}>
          Stories and quotes you save appear here. They are kept on this device.
        </Text>
      ) : null}

      {saved.length > 0 ? <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>STORIES</Text> : null}
      {saved.map((story) => (
        <Pressable
          key={story.slug}
          onPress={() => router.push(`/story/${story.slug}`)}
          style={[styles.row, { backgroundColor: light.surface, borderColor: light.border }]}
          accessibilityRole="button"
        >
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.rowTitle, { color: light.text, fontFamily: fonts.display }]}>{story.title}</Text>
            {story.collectionTitle ? (
              <Text style={[styles.rowMeta, { color: light.textMuted, fontFamily: fonts.ui }]}>{story.collectionTitle}</Text>
            ) : null}
          </View>
          <Ionicons name="chevron-forward" size={20} color={light.accent} />
        </Pressable>
      ))}

      {quotes.length > 0 ? <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>QUOTES</Text> : null}
      {quotes.map((quote) => (
        <View key={`${quote.storySlug}:${quote.blockId}`} style={[styles.quote, { backgroundColor: light.surface, borderColor: light.border }]}>
          <Text style={[styles.quoteText, { color: light.text, fontFamily: fonts.bodyItalic }]}>“{quote.text}”</Text>
          <View style={styles.quoteFoot}>
            <Text
              onPress={() => router.push(`/story/${quote.storySlug}`)}
              style={[styles.rowMeta, { color: light.accent, fontFamily: fonts.uiBold, flex: 1 }]}
              accessibilityRole="link"
            >
              {quote.storyTitle}
            </Text>
            <Pressable onPress={() => toggle(quote)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remove quote">
              <Ionicons name="trash-outline" size={18} color={light.textMuted} />
            </Pressable>
          </View>
        </View>
      ))}

      <Text style={[styles.body, styles.later, { color: light.textMuted, fontFamily: fonts.ui }]}>
        Your streak, subscription and settings will live here.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 12, paddingBottom: 48 },
  heading: { fontSize: 28 },
  kicker: { fontSize: 11, letterSpacing: 1.4, marginTop: 12 },
  body: { fontSize: 15, lineHeight: 22 },
  later: { marginTop: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, borderWidth: 1 },
  rowTitle: { fontSize: 18, lineHeight: 24 },
  rowMeta: { fontSize: 13 },
  quote: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 12 },
  quoteText: { fontSize: 16, lineHeight: 25 },
  quoteFoot: { flexDirection: 'row', alignItems: 'center', gap: 12 },
});
