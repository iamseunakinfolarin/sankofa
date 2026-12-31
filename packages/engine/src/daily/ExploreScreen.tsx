import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../config/app';

const ROWS: { href: string; title: string; body: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { href: '/proverbs', title: 'Proverbs', body: 'Wisdom from many peoples, with its meaning and story.', icon: 'chatbubble-ellipses-outline' },
  { href: '/phrases', title: 'Phrases', body: 'Everyday words, spoken by native speakers.', icon: 'volume-high-outline' },
  { href: '/people', title: 'Great Africans', body: 'Leaders, scientists, artists and more.', icon: 'people-outline' },
  { href: '/facts', title: 'Did you know', body: 'Short facts, each with its source.', icon: 'bulb-outline' },
];

/** The Explore tab. For now a plain index of the daily kinds; browsing by country, era and person comes later. */
export function ExploreScreen() {
  const { light, fonts } = useApp().theme;
  const router = useRouter();
  return (
    <ScrollView style={{ backgroundColor: light.background }} contentContainerStyle={styles.content} testID="explore">
      {ROWS.map((row) => (
        <Pressable
          key={row.href}
          onPress={() => router.push(row.href)}
          style={[styles.row, { backgroundColor: light.surface, borderColor: light.border }]}
          accessibilityRole="button"
          testID={`explore-${row.href.slice(1)}`}
        >
          <Ionicons name={row.icon} size={26} color={light.emphasis} />
          <View style={styles.text}>
            <Text style={[styles.title, { color: light.accent, fontFamily: fonts.display }]}>{row.title}</Text>
            <Text style={[styles.body, { color: light.textMuted, fontFamily: fonts.ui }]}>{row.body}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={light.accent} />
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 14, borderWidth: 1 },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 22, lineHeight: 28 },
  body: { fontSize: 14, lineHeight: 20 },
});
