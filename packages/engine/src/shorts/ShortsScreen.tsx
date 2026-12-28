import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../config/app';
import type { ShortItem } from '../data/shorts';
import { useShortsFeed } from '../data/shorts';
import { useDeviceValue } from '../device/store';
import { ProfileButton } from '../shell/ProfileButton';
import { ShortPage } from './ShortPage';

const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

export function ShortsScreen() {
  const app = useApp();
  const { dark, fonts } = app.theme;
  const insets = useSafeAreaInsets();
  const { state, reload } = useShortsFeed();
  const [height, setHeight] = useState(0);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<ShortItem>>(null);

  // Browsers block sound until the first tap, so the web build starts muted.
  const [muted, setMuted] = useDeviceValue('shorts:muted', Platform.OS === 'web');
  const [captionsOn, setCaptionsOn] = useDeviceValue('shorts:captions', true);

  const focused = useIsFocused();
  const [foreground, setForeground] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => setForeground(next === 'active'));
    return () => sub.remove();
  }, []);

  const onViewable = useRef(({ viewableItems }: { viewableItems: { index?: number | null }[] }) => {
    const first = viewableItems[0];
    if (first?.index != null) setIndex(first.index);
  }).current;

  const shorts = state.status === 'ready' ? state.shorts : [];
  const goNext = useCallback(() => {
    list.current?.scrollToIndex({ index: Math.min(index + 1, shorts.length - 1), animated: true });
  }, [index, shorts.length]);

  const message = (title: string, body: string, retry?: boolean) => (
    <View style={styles.message}>
      <Text style={[styles.messageTitle, { color: dark.text, fontFamily: fonts.display }]}>{title}</Text>
      <Text style={[styles.messageBody, { color: dark.textMuted, fontFamily: fonts.ui }]}>{body}</Text>
      {retry ? (
        <Pressable onPress={reload} style={[styles.retry, { borderColor: dark.border }]} accessibilityRole="button">
          <Text style={{ color: dark.text, fontFamily: fonts.uiBold }}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );

  return (
    <View style={[styles.screen, { backgroundColor: dark.background }]} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {state.status === 'loading' ? (
        <View style={styles.message}>
          <ActivityIndicator color={dark.accent} />
        </View>
      ) : state.status === 'not-connected' ? (
        message('Not connected yet', 'This build has no content server settings. Add them to .env.local and restart.')
      ) : state.status === 'error' ? (
        message('Could not load Shorts', 'Check your connection and try again.', true)
      ) : shorts.length === 0 ? (
        message('No Shorts yet', 'Published Shorts will appear here.', true)
      ) : height > 0 ? (
        <FlatList
          ref={list}
          data={shorts}
          keyExtractor={(item) => item.id}
          renderItem={({ item, index: i }) => (
            <ShortPage
              short={item}
              height={height}
              current={i === index}
              active={i === index && focused && foreground}
              near={Math.abs(i - index) <= 1}
              hasNext={i < shorts.length - 1}
              onNext={goNext}
              muted={muted}
              onToggleMuted={() => setMuted(!muted)}
              captionsOn={captionsOn}
              onToggleCaptions={() => setCaptionsOn(!captionsOn)}
              bottomInset={0}
            />
          )}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          pagingEnabled
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={VIEWABILITY}
          windowSize={3}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          extraData={{ index, focused, foreground, muted, captionsOn, height }}
          testID="shorts-feed"
        />
      ) : null}
      <View style={[styles.profile, { top: insets.top + 8 }]}>
        <ProfileButton color={dark.text} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  profile: { position: 'absolute', right: 12 },
  message: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  messageTitle: { fontSize: 24, textAlign: 'center' },
  messageBody: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  retry: { marginTop: 12, paddingHorizontal: 22, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
