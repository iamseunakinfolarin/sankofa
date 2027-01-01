import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import { useCollections, type CollectionItem } from '../data/stories';
import { useReadingMarks } from '../device/reading';
import { Notice, OfflineBanner } from '../shared/Notice';
import { PatternRule } from '../shell/PatternRule';

/** The Stories tab: collections grouped by pillar, with a way back into a half-read story. */
export function StoriesScreen() {
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const { state, reload } = useCollections();
  const [marks] = useReadingMarks();

  if (state.status === 'loading') return <Notice loading />;
  if (state.status === 'not-connected') {
    return <Notice title="Not connected yet" body="This build has no content server settings. Add them to .env.local and restart." />;
  }
  if (state.status === 'error') {
    return <Notice title="Could not load stories" body="Check your connection and try again. Stories you have already opened stay on this device." onRetry={reload} />;
  }
  if (state.data.length === 0) return <Notice title="No stories yet" body="Published collections will appear here." onRetry={reload} />;

  const resume = Object.entries(marks)
    .filter(([, mark]) => !mark.done && mark.position > 0.02)
    .sort((a, b) => b[1].at - a[1].at)[0];

  const groups: { pillar: string; name: string; collections: CollectionItem[] }[] = [];
  for (const collection of state.data) {
    const group = groups.find((g) => g.pillar === collection.pillar_slug);
    if (group) group.collections.push(collection);
    else groups.push({ pillar: collection.pillar_slug, name: collection.pillar_name, collections: [collection] });
  }

  return (
    <View style={{ flex: 1, backgroundColor: light.background }}>
      {state.offline ? <OfflineBanner /> : null}
      <ScrollView contentContainerStyle={styles.content} testID="stories-library">
        {resume ? (
          <Pressable
            onPress={() => router.push(`/story/${resume[0]}`)}
            style={[styles.resume, { backgroundColor: light.surface, borderColor: light.border }]}
            accessibilityRole="button"
            accessibilityLabel={`Continue reading ${resume[1].title}`}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>CONTINUE READING</Text>
              <Text numberOfLines={2} style={[styles.resumeTitle, { color: light.text, fontFamily: fonts.display }]}>
                {resume[1].title}
              </Text>
              <View style={[styles.track, { backgroundColor: light.border }]}>
                <View style={[styles.fill, { backgroundColor: light.emphasis, width: `${Math.round(resume[1].position * 100)}%` }]} />
              </View>
            </View>
            <Ionicons name="chevron-forward" size={22} color={light.accent} />
          </Pressable>
        ) : null}

        {groups.map((group) => (
          <View key={group.pillar} style={styles.group}>
            <View style={styles.groupHead}>
              <Text style={[styles.kicker, { color: light.accent, fontFamily: fonts.uiBold }]} accessibilityRole="header">
                {group.name.toUpperCase()}
              </Text>
              <PatternRule colors={[light.accent, light.emphasis]} count={5} />
            </View>
            {group.collections.map((collection) => {
              const cover = mediaUrl(app.backend.mediaBaseUrl, collection.cover_key);
              return (
                <Pressable
                  key={collection.id}
                  onPress={() => router.push(`/collection/${collection.slug}`)}
                  style={[styles.card, { backgroundColor: light.surface, borderColor: light.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={`${collection.title}, ${collection.story_count} stories`}
                  testID={`collection-${collection.slug}`}
                >
                  {cover ? <Image source={cover} style={styles.cover} contentFit="cover" accessible={false} accessibilityLabel="" /> : null}
                  <View style={styles.cardText}>
                    <Text style={[styles.cardTitle, { color: light.text, fontFamily: fonts.display }]}>{collection.title}</Text>
                    {collection.description ? (
                      <Text numberOfLines={3} style={[styles.cardBody, { color: light.textMuted, fontFamily: fonts.ui }]}>
                        {collection.description}
                      </Text>
                    ) : null}
                    <Text style={[styles.count, { color: light.accent, fontFamily: fonts.uiBold }]}>
                      {collection.story_count} {collection.story_count === 1 ? 'story' : 'stories'}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 40, gap: 28 },
  resume: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderRadius: 14, borderWidth: 1 },
  resumeTitle: { fontSize: 20, lineHeight: 26 },
  track: { height: 3, borderRadius: 2, marginTop: 6, overflow: 'hidden' },
  fill: { height: 3 },
  kicker: { fontSize: 11, letterSpacing: 1.4 },
  group: { gap: 14 },
  groupHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  cover: { width: '100%', aspectRatio: 2 },
  cardText: { padding: 16, gap: 6 },
  cardTitle: { fontSize: 24, lineHeight: 30 },
  cardBody: { fontSize: 14, lineHeight: 21 },
  count: { fontSize: 12, letterSpacing: 0.4, marginTop: 4 },
});
