import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { reportCrash } from '../crash/crash';

/**
 * Shown in place of a screen that broke. It stands outside the app's own setup (that may
 * be what broke), so it uses plain colours and the phone's own font.
 * Expo Router picks it up when a layout file exports it as ErrorBoundary.
 */
export function ErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> | void }) {
  useEffect(() => {
    reportCrash(error);
  }, [error]);
  return (
    <View style={styles.screen} testID="error-screen">
      <Text style={styles.title} accessibilityRole="header">
        Something went wrong
      </Text>
      <Text style={styles.body}>This screen could not be shown. Nothing of yours was lost.</Text>
      <Pressable onPress={() => void retry()} style={styles.button} accessibilityRole="button" testID="error-retry">
        <Text style={styles.buttonText}>Try again</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 28, backgroundColor: '#FFFFFF' },
  title: { fontSize: 26, fontWeight: '700', color: '#1B1714', marginBottom: 10 },
  body: { fontSize: 17, lineHeight: 25, color: '#4A433D', marginBottom: 24 },
  button: { alignSelf: 'flex-start', backgroundColor: '#1B1714', borderRadius: 999, paddingHorizontal: 22, paddingVertical: 14 },
  buttonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
