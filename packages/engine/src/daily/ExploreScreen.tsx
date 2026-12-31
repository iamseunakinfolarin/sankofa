import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { useExploreIndex, type ExploreChoice, type ExploreKind } from '../data/explore';
import { OfflineBanner } from '../shared/Notice';

const GROUPS: { kind: ExploreKind; title: string }[] = [
  { kind: 'pillar', title: 'By topic' },
  { kind: 'country', title: 'By country' },
  { kind: 'era', title: 'By era' },
  { kind: 'person', title: 'By person' },
];

const ROWS: { href: string; title: string; body: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { href: '/proverbs', title: 'Proverbs', body: 'Wisdom from many peoples, with its meaning and story.', icon: 'chatbubble-ellipses-outline' },
  { href: '/phrases', title: 'Phrases', body: 'Everyday words, spoken by native speakers.', icon: 'volume-high-outline' },
  { href: '/people', title: 'Great Africans', body: 'Leaders, scientists, artists and more.', icon: 'people-outline' },
  { href: '/facts', title: 'Did you know', body: 'Short facts, each with its source.', icon: 'bulb-outline' },
];

/** The Explore tab: browse by topic, country, era and person, then the four libraries. */
export function ExploreScreen() {
  const { light, fonts } = useApp().theme;
  const router = useRouter();
  const { state } = useExploreIndex();
  const choices = state.status === 'ready' ? state.data : [];
  const open = (choice: ExploreChoice) => router.push(choice.kind === 'person' ? `/person/${choice.slug}` : `/browse/${choice.kind}/${choice.slug}`);
  return (
    <View style={{ flex: 1, backgroundColor: light.background }}>
      {state.status === 'ready' && state.offline ? <OfflineBanner /> : null}
      <ScrollView contentContainerStyle={styles.content} testID="explore">
        {GROUPS.map((group) => {
          const list = choices.filter((c) => c.kind === group.kind);
          if (list.length === 0) return null;
          return (
            <View key={group.kind} style={styles.group} testID={`explore-group-${group.kind}`}>
              <Text style={[styles.groupTitle, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
                {group.title}
              </Text>
              <View style={styles.chips}>
                {list.map((choice) => (
                  <Pressable
                    key={choice.slug}
                    onPress={() => open(choice)}
                    style={[styles.chip, { backgroundColor: light.surface, borderColor: light.border }]}
                    accessibilityRole="button"
                    accessibilityLabel={choice.kind === 'person' ? choice.name : `${choice.name}, ${choice.item_count} ${choice.item_count === 1 ? 'item' : 'items'}`}
                    testID={`explore-${choice.kind}-${choice.slug}`}
                  >
                    <Text style={{ color: light.text, fontFamily: fonts.uiBold, fontSize: 15 }}>{choice.name}</Text>
                    {choice.kind !== 'person' ? <Text style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: 13 }}>{choice.item_count}</Text> : null}
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
        <Text style={[styles.groupTitle, { color: light.accent, fontFamily: fonts.display, marginTop: choices.length ? 10 : 0 }]} accessibilityRole="header">
          Libraries
        </Text>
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
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 8, gap: 12, paddingBottom: 48 },
  group: { gap: 10, marginBottom: 6 },
  groupTitle: { fontSize: 22, lineHeight: 28 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, height: 40, borderRadius: 20, borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 14, borderWidth: 1 },
  text: { flex: 1, gap: 3 },
  title: { fontSize: 22, lineHeight: 28 },
  body: { fontSize: 14, lineHeight: 20 },
});
