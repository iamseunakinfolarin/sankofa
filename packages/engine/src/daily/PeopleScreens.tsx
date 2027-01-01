import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArchiveLock } from '../subscription/Locked';
import { useApp } from '../config/app';
import { mediaUrl } from '../data/client';
import { lifeDates, usePeople, usePerson } from '../data/daily';
import { SourceList } from '../shared/SourceList';
import { LoadedScreen } from './parts';

/** The Great Africans library: a grid of portrait cards. */
export function PeopleScreen() {
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const { state, reload } = usePeople();
  return (
    <LoadedScreen
      title="Explore"
      fallback="/explore"
      what="The Great Africans library"
      state={state}
      reload={reload}
      isEmpty={(list) => list.length === 0}
      emptyTitle="No profiles yet"
      emptyBody="Published profiles will appear here."
    >
      {(list) => (
        <ScrollView contentContainerStyle={styles.list} testID="people">
          <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
            Great Africans
          </Text>
          <View style={styles.grid}>
            {list.map((person) => {
              const portrait = mediaUrl(app.backend.mediaBaseUrl, person.portrait_key);
              return (
                <Pressable
                  key={person.id}
                  onPress={() => router.push(`/person/${person.slug}`)}
                  style={[styles.card, { backgroundColor: light.surface, borderColor: light.border }]}
                  accessibilityRole="button"
                  accessibilityLabel={person.name}
                  testID={`person-card-${person.slug}`}
                >
                  {portrait ? (
                    <Image source={portrait} style={styles.cardPortrait} contentFit="cover" accessible={false} accessibilityLabel="" />
                  ) : (
                    <View style={[styles.cardPortrait, styles.noPortrait, { backgroundColor: light.border }]}>
                      <Ionicons name="person-outline" size={40} color={light.textMuted} />
                    </View>
                  )}
                  <View style={styles.cardText}>
                    <Text style={[styles.cardName, { color: light.text, fontFamily: fonts.display }]}>{person.name}</Text>
                    <Text style={[styles.meta, { color: light.textMuted, fontFamily: fonts.ui }]}>
                      {[person.country_name, lifeDates(person)].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <ArchiveLock todays="Today's Great African" rest="The full library of Great Africans" />
        </ScrollView>
      )}
    </LoadedScreen>
  );
}

/** One person: portrait, profile, sources, and every story and Short linked to them. */
export function PersonScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const { state, reload } = usePerson(slug);
  return (
    <LoadedScreen
      title="Great Africans"
      fallback="/people"
      what="This profile"
      state={state}
      reload={reload}
      isEmpty={(person) => person === null}
      paid
      emptyTitle="Profile not found"
      emptyBody="It may have been removed."
    >
      {(found) => {
        const person = found!;
        const portrait = mediaUrl(app.backend.mediaBaseUrl, person.portrait_key);
        const offline = state.status === 'ready' && state.offline;
        return (
          <ScrollView contentContainerStyle={styles.page} testID="person">
            {portrait ? (
              <View>
                <Image source={portrait} style={styles.portrait} contentFit="cover" accessibilityLabel={`Portrait of ${person.name}`} />
                {person.portrait_credit ? (
                  <Text style={[styles.credit, { color: light.textMuted, fontFamily: fonts.ui }]}>{person.portrait_credit}</Text>
                ) : null}
              </View>
            ) : null}
            <View style={styles.body}>
              <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>
                {[person.country_name, lifeDates(person)].filter(Boolean).join(' · ').toUpperCase()}
              </Text>
              <Text style={[styles.name, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
                {person.name}
              </Text>
              {person.summary ? <Text style={[styles.summary, { color: light.text, fontFamily: fonts.bodyItalic }]}>{person.summary}</Text> : null}
              {(person.profile ?? '')
                .split(/\n\s*\n/)
                .filter((paragraph) => paragraph.trim())
                .map((paragraph, i) => (
                  <Text key={i} style={[styles.paragraph, { color: light.text, fontFamily: fonts.body }]}>
                    {paragraph.trim()}
                  </Text>
                ))}

              {person.stories.length > 0 ? (
                <View style={[styles.section, { borderTopColor: light.border }]}>
                  <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>Stories</Text>
                  {person.stories.map((story) => (
                    <Pressable
                      key={story.slug}
                      onPress={() => router.push(`/story/${story.slug}`)}
                      style={[styles.link, { backgroundColor: light.surface, borderColor: light.border }]}
                      accessibilityRole="button"
                      testID={`person-story-${story.slug}`}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.linkTitle, { color: light.text, fontFamily: fonts.display }]}>{story.title}</Text>
                        <Text style={[styles.meta, { color: light.textMuted, fontFamily: fonts.ui }]}>
                          {[story.collection_title, story.reading_minutes ? `${story.reading_minutes} min read` : null].filter(Boolean).join(' · ')}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={20} color={light.accent} />
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {person.shorts.length > 0 ? (
                <View style={[styles.section, { borderTopColor: light.border }]}>
                  <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>Shorts</Text>
                  {person.shorts.map((short) => (
                    <Pressable
                      key={short.slug}
                      onPress={offline ? undefined : () => router.push(`/short/${short.slug}`)}
                      style={[styles.link, { backgroundColor: light.surface, borderColor: light.border, opacity: offline ? 0.55 : 1 }]}
                      accessibilityRole="button"
                      accessibilityState={{ disabled: offline }}
                      testID={`person-short-${short.slug}`}
                    >
                      <Ionicons name="play-circle" size={28} color={light.emphasis} />
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text style={[styles.linkTitle, { color: light.text, fontFamily: fonts.display }]}>{short.title}</Text>
                        <Text style={[styles.meta, { color: light.textMuted, fontFamily: fonts.ui }]}>
                          {offline ? 'Needs a connection' : `${Math.max(1, Math.round(short.duration_ms / 1000))} seconds`}
                        </Text>
                      </View>
                    </Pressable>
                  ))}
                </View>
              ) : null}

              {person.sources.length > 0 ? (
                <View style={[styles.section, { borderTopColor: light.border }]}>
                  <Text style={[styles.sectionTitle, { color: light.accent, fontFamily: fonts.display }]}>Sources</Text>
                  <SourceList sources={person.sources} palette={light} fonts={fonts} />
                </View>
              ) : null}
            </View>
          </ScrollView>
        );
      }}
    </LoadedScreen>
  );
}

const styles = StyleSheet.create({
  list: { paddingBottom: 48 },
  heading: { fontSize: 32, lineHeight: 38, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 14, gap: 12 },
  card: { width: '47%', flexGrow: 1, maxWidth: '50%', borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  cardPortrait: { width: '100%', aspectRatio: 0.8 },
  noPortrait: { alignItems: 'center', justifyContent: 'center' },
  cardText: { padding: 12, gap: 3 },
  cardName: { fontSize: 18, lineHeight: 23 },
  meta: { fontSize: 12, lineHeight: 17 },
  page: { paddingBottom: 56 },
  portrait: { width: '100%', aspectRatio: 1 },
  credit: { fontSize: 12, lineHeight: 17, paddingHorizontal: 22, paddingTop: 8 },
  body: { padding: 22, gap: 12 },
  kicker: { fontSize: 11, letterSpacing: 1.2 },
  name: { fontSize: 34, lineHeight: 40 },
  summary: { fontSize: 18, lineHeight: 27 },
  paragraph: { fontSize: 17, lineHeight: 27 },
  section: { marginTop: 14, paddingTop: 20, borderTopWidth: 1, gap: 10 },
  sectionTitle: { fontSize: 21 },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: 12, borderWidth: 1 },
  linkTitle: { fontSize: 18, lineHeight: 24 },
});
