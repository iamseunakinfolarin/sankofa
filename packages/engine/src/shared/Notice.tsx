import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../config/app';

/** A full-area message on a light screen: loading, nothing here, or something went wrong. */
export function Notice({ title, body, onRetry, loading }: { title?: string; body?: string; onRetry?: () => void; loading?: boolean }) {
  const { light, fonts } = useApp().theme;
  return (
    <View style={styles.notice}>
      {loading ? <ActivityIndicator color={light.accent} /> : null}
      {title ? <Text style={[styles.title, { color: light.accent, fontFamily: fonts.display }]}>{title}</Text> : null}
      {body ? <Text style={[styles.body, { color: light.textMuted, fontFamily: fonts.ui }]}>{body}</Text> : null}
      {onRetry ? (
        <Pressable onPress={onRetry} style={[styles.retry, { borderColor: light.accent }]} accessibilityRole="button">
          <Text style={{ color: light.accent, fontFamily: fonts.uiBold }}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** A slim line saying the reader is seeing the copy saved on this device. */
export function OfflineBanner() {
  const { light, fonts } = useApp().theme;
  return (
    <View style={[styles.banner, { backgroundColor: light.border }]} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={15} color={light.text} />
      <Text style={[styles.bannerText, { color: light.text, fontFamily: fonts.ui }]}>No connection. Showing what is saved on this device.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  title: { fontSize: 24, textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center', maxWidth: 320 },
  retry: { marginTop: 12, paddingHorizontal: 22, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, paddingVertical: 8 },
  bannerText: { fontSize: 13, flex: 1 },
});
