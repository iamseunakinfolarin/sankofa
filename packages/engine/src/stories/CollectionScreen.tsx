import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import { useCollections, useCollectionStories } from '../data/stories';
import { useReadingMarks } from '../device/reading';
import { Notice, OfflineBanner } from '../shared/Notice';
import { ScreenHeader } from '../shared/ScreenHeader';

/** One collection: what it is, and its stories in reading order. */
export function CollectionScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const collections = useCollections();
  const stories = useCollectionStories(slug);
  const [marks] = useReadingMarks();

  const collection = collections.state.status === 'ready' ? collections.state.data.find((c) => c.slug === slug) : undefined;
  const cover = mediaUrl(app.backend.mediaBaseUrl, collection?.cover_key ?? null);
  const state = stories.state;

  return (
    <View style={{ flex: 1, backgroundColor: light.background }}>
      <ScreenHeader title="Stories" fallback="/stories" />
      {state.status === 'ready' && state.offline ? <OfflineBanner /> : null}
      {state.status === 'loading' ? (
        <Notice loading />
      ) : state.status === 'not-connected' ? (
        <Notice title="Not connected yet" body="This build has no content server settings." />
      ) : state.status === 'error' ? (
        <Notice
          title="Not saved on this device yet"
          body="This collection needs a connection the first time you open it."
          onRetry={stories.reload}
        />
      ) : state.data.length === 0 ? (
        <Notice title="Nothing here" body="This collection has no published stories." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} testID="collection">
          {cover ? <Image source={cover} style={styles.cover} contentFit="cover" accessible={false} accessibilityLabel="" /> : null}
          <View style={styles.head}>
            <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>
              {(collection?.pillar_name ?? state.data[0]!.pillar_name).toUpperCase()}
            </Text>
            <Text style={[styles.title, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
              {collection?.title ?? state.data[0]!.collection_title}
            </Text>
            {collection?.description ? (
              <Text style={[styles.description, { color: light.text, fontFamily: fonts.body }]}>{collection.description}</Text>
            ) : null}
            {cover && collection?.cover_credit ? (
              <Text style={[styles.credit, { color: light.textMuted, fontFamily: fonts.ui }]}>Cover: {collection.cover_credit}</Text>
            ) : null}
          </View>
          {state.data.map((story, i) => {
            const mark = marks[story.slug];
            return (
              <Pressable
                key={story.id}
                onPress={() => router.push(`/story/${story.slug}`)}
                style={[styles.row, { borderTopColor: light.border }]}
                accessibilityRole="button"
                accessibilityLabel={`${i + 1}. ${story.title}${mark?.done ? ', read' : ''}`}
                testID={`story-row-${story.slug}`}
              >
                <Text style={[styles.number, { color: light.emphasis, fontFamily: fonts.display }]}>{i + 1}</Text>
                <View style={styles.rowText}>
                  <Text style={[styles.rowTitle, { color: light.text, fontFamily: fonts.display }]}>{story.title}</Text>
                  {story.summary ? (
                    <Text numberOfLines={2} style={[styles.rowBody, { color: light.textMuted, fontFamily: fonts.ui }]}>
                      {story.summary}
                    </Text>
                  ) : null}
                  <Text style={[styles.meta, { color: light.textMuted, fontFamily: fonts.ui }]}>
                    {story.reading_minutes ? `${story.reading_minutes} min read` : ''}
                    {mark && !mark.done && mark.position > 0.02 ? `  ·  ${Math.round(mark.position * 100)}% read` : ''}
                  </Text>
                </View>
                {mark?.done ? (
                  <Ionicons name="checkmark-circle" size={22} color={light.accent} accessibilityLabel="Read" />
                ) : story.is_locked ? (
                  <Ionicons name="lock-closed-outline" size={20} color={light.textMuted} accessibilityLabel="Subscribers" testID={`story-lock-${story.slug}`} />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingBottom: 48 },
  cover: { width: '100%', aspectRatio: 2 },
  head: { padding: 20, gap: 8 },
  kicker: { fontSize: 11, letterSpacing: 1.4 },
  title: { fontSize: 32, lineHeight: 38 },
  description: { fontSize: 17, lineHeight: 26 },
  credit: { fontSize: 12, lineHeight: 17 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingHorizontal: 20, paddingVertical: 18, borderTopWidth: 1 },
  number: { fontSize: 24, lineHeight: 28, width: 26 },
  rowText: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 20, lineHeight: 26 },
  rowBody: { fontSize: 14, lineHeight: 20 },
  meta: { fontSize: 12, marginTop: 2 },
});
