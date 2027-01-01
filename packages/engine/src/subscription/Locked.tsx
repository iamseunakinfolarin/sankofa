import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAccount } from '../account/Account';
import { useApp } from '../config/app';
import { useKidSafe } from '../device/age';

/**
 * Shown where paid content would be. It says plainly what is locked and leads to the
 * subscription page. No countdowns and no pressure.
 */
export function LockedCard({ title, body, dark = false, testID = 'locked-card' }: { title: string; body: string; dark?: boolean; testID?: string }) {
  const { theme } = useApp();
  const palette = dark ? theme.dark : theme.light;
  const router = useRouter();
  const kidSafe = useKidSafe();
  return (
    <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]} testID={testID}>
      <Ionicons name="lock-closed-outline" size={22} color={palette.emphasis} />
      <Text style={[styles.title, { color: palette.text, fontFamily: theme.fonts.display }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.body, { color: palette.textMuted, fontFamily: theme.fonts.ui }]}>{body}</Text>
      <Pressable
        onPress={() => router.push('/paywall')}
        style={[styles.button, { backgroundColor: palette.accent }]}
        accessibilityRole="button"
        testID={`${testID}-open`}
      >
        <Text style={[styles.buttonText, { color: palette.background, fontFamily: theme.fonts.uiBold }]}>{kidSafe ? 'What a subscription adds' : 'See the subscription'}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, borderRadius: 14, borderWidth: 1, gap: 8, marginTop: 24, alignItems: 'flex-start' },
  title: { fontSize: 22, lineHeight: 28 },
  body: { fontSize: 15, lineHeight: 22 },
  button: { height: 44, paddingHorizontal: 20, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  buttonText: { fontSize: 15 },
});

/**
 * At the end of a library list: for a free reader, says that today's item is free
 * and the rest comes with a subscription. Nothing for a subscriber.
 */
export function ArchiveLock({ todays, rest }: { todays: string; rest: string }) {
  const subscribed = useAccount().access.subscribed;
  if (subscribed) return null;
  return (
    <View style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
      <LockedCard title={`${rest} comes with a subscription`} body={`${todays} is free, and changes every day.`} testID="archive-lock" />
    </View>
  );
}
