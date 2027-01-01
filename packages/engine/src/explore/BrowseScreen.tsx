import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import { useExploreIndex, useExploreItems, type ExploreItem } from '../data/explore';
import { LoadedScreen } from '../daily/parts';
import { useReadingMarks } from '../device/reading';
import { useDeviceValue } from '../device/store';

const SECTIONS: { type: ExploreItem['item_type']; title: string }[] = [
  { type: 'story', title: 'Stories' },
  { type: 'short', title: 'Shorts' },
  { type: 'person', title: 'People' },
  { type: 'fact', title: 'Did you know' },
];

const KIND_LABEL: Record<string, string> = { pillar: 'Topic', country: 'Country', era: 'Era' };

/** Everything published under one pillar, country or era. */
export function BrowseScreen() {
  const { kind, slug } = useLocalSearchParams<{ kind: string; slug: string }>();
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const { state, reload } = useExploreItems(kind, slug);
  const index = useExploreIndex();
  const [marks] = useReadingMarks();
  const [watched] = useDeviceValue<string[]>('done:short', []);
  const name = index.state.status === 'ready' ? index.state.data.find((c) => c.kind === kind && c.slug === slug)?.name : undefined;

  return (
    <LoadedScreen
      title="Explore"
      fallback="/explore"
      what="This page"
      state={state}
      reload={reload}
      isEmpty={(list) => list.length === 0}
      emptyTitle="Nothing here yet"
      emptyBody="Published stories and Shorts will appear here."
    >
      {(list) => (
        <ScrollView contentContainerStyle={styles.content} testID="browse">
          <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{(KIND_LABEL[kind] ?? '').toUpperCase()}</Text>
          <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
            {name ?? slug}
          </Text>
          {SECTIONS.map((section) => {
            const items = list.filter((i) => i.item_type === section.type);
            if (items.length === 0) return null;
            return (
              <View key={section.type} style={styles.section}>
                <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>{section.title}</Text>
                {items.map((item) => {
                  const finished = item.item_type === 'story' ? marks[item.item_slug]?.done : item.item_type === 'short' ? watched.includes(item.item_id) : false;
                  const image = item.item_type === 'fact' ? null : mediaUrl(app.backend.mediaBaseUrl, item.media_key);
                  const href = item.item_type === 'fact' ? null : `/${item.item_type}/${item.item_slug}`;
                  return (
                    <Pressable
                      key={`${item.item_type}:${item.item_id}`}
                      onPress={href ? () => router.push(href) : undefined}
                      disabled={!href}
                      style={[styles.row, { backgroundColor: light.surface, borderColor: light.border }]}
                      accessibilityRole={href ? 'button' : undefined}
                      testID={`browse-${item.item_type}-${item.item_slug}`}
                    >
                      {image ? <Image source={image} style={item.item_type === 'short' ? styles.poster : styles.portrait} contentFit="cover" accessible={false} accessibilityLabel="" /> : null}
                      <View style={{ flex: 1, gap: 3 }}>
                        <Text style={[item.item_type === 'fact' ? styles.fact : styles.title, { color: light.text, fontFamily: item.item_type === 'fact' ? fonts.body : fonts.display }]}>
                          {item.title}
                        </Text>
                        {item.detail ? (
                          <Text numberOfLines={2} style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 19 }}>
                            {item.detail}
                          </Text>
                        ) : null}
                      </View>
                      {finished ? (
                        <Ionicons name="checkmark-circle" size={22} color={light.accent} accessibilityLabel={item.item_type === 'short' ? 'Watched' : 'Read'} />
                      ) : href ? (
                        <Ionicons name="chevron-forward" size={20} color={light.accent} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            );
          })}
        </ScrollView>
      )}
    </LoadedScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 8, paddingBottom: 48, gap: 6 },
  kicker: { fontSize: 11, letterSpacing: 1.3 },
  heading: { fontSize: 32, lineHeight: 38 },
  section: { gap: 10, marginTop: 18 },
  sectionTitle: { fontSize: 20, lineHeight: 26 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 12, borderWidth: 1 },
  title: { fontSize: 18, lineHeight: 24 },
  fact: { fontSize: 16, lineHeight: 24 },
  poster: { width: 40, height: 71, borderRadius: 6 },
  portrait: { width: 48, height: 60, borderRadius: 6 },
});
