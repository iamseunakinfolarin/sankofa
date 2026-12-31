import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../config/app';

/** The top bar of a pushed light screen: back, a small title, and room for buttons. */
export function ScreenHeader({ title, fallback, right }: { title?: string | null; fallback: string; right?: ReactNode }) {
  const { light, fonts } = useApp().theme;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  // Opened from a link there is nothing to go back to, so go to the screen's natural parent.
  const back = () => (router.canGoBack() ? router.back() : router.replace(fallback));
  return (
    <View style={[styles.bar, { paddingTop: insets.top, backgroundColor: light.background }]}>
      <Pressable onPress={back} hitSlop={8} style={styles.button} accessibilityRole="button" accessibilityLabel="Back">
        <Ionicons name="chevron-back" size={26} color={light.accent} />
      </Pressable>
      <Text numberOfLines={1} style={[styles.title, { color: light.textMuted, fontFamily: fonts.ui }]}>
        {title ?? ''}
      </Text>
      <View style={styles.right}>{right}</View>
    </View>
  );
}

export function HeaderButton({
  icon,
  label,
  onPress,
  active,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  active?: boolean;
}) {
  const { light } = useApp().theme;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={styles.button}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={active === undefined ? undefined : { selected: active }}
    >
      <Ionicons name={icon} size={23} color={active ? light.emphasis : light.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontSize: 13, letterSpacing: 0.2 },
  right: { flexDirection: 'row', alignItems: 'center' },
});
