import { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useIsFocused, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../config/app';
import { useShortsFeed } from '../data/shorts';
import { useDeviceValue } from '../device/store';
import { ShortPage } from './ShortPage';

/** One Short on its own, opened from a story. */
export function ShortScreen() {
  const { slug, today } = useLocalSearchParams<{ slug: string; today?: string }>();
  const { dark, fonts } = useApp().theme;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { state } = useShortsFeed();
  const [height, setHeight] = useState(0);
  const [muted, setMuted] = useDeviceValue('shorts:muted', Platform.OS === 'web');
  const [captionsOn, setCaptionsOn] = useDeviceValue('shorts:captions', true);
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => setForeground(next === 'active'));
    return () => sub.remove();
  }, []);

  const short = state.status === 'ready' ? state.shorts.find((s) => s.slug === slug) : undefined;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/shorts'));

  return (
    <View style={[styles.screen, { backgroundColor: dark.background }]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {short && height > 0 ? (
        <ShortPage
          short={short}
          height={height}
          current
          active={focused && foreground}
          near
          hasNext={false}
          onNext={() => {}}
          muted={muted}
          onToggleMuted={() => setMuted(!muted)}
          captionsOn={captionsOn}
          onToggleCaptions={() => setCaptionsOn(!captionsOn)}
          bottomInset={insets.bottom}
          showStoryLink={false}
          freeToday={today === '1'}
        />
      ) : (
        <View style={styles.message}>
          {state.status === 'loading' ? (
            <ActivityIndicator color={dark.accent} />
          ) : (
            <Text style={{ color: dark.textMuted, fontFamily: fonts.ui, fontSize: 15, textAlign: 'center' }}>
              {state.status === 'ready' ? 'This Short is not available.' : 'This Short needs a connection.'}
            </Text>
          )}
        </View>
      )}
      <Pressable onPress={close} hitSlop={10} style={[styles.close, { top: insets.top + 8 }]} accessibilityRole="button" accessibilityLabel="Close">
        <Ionicons name="close" size={28} color={dark.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  close: { position: 'absolute', left: 12, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
