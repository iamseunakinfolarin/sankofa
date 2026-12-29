import { StyleSheet, Text, View } from 'react-native';
import { useApp } from '../config/app';
import { PatternRule } from './PatternRule';

/** Stands in for a screen that a later phase builds. */
export function PlaceholderScreen({ title, body }: { title: string; body: string }) {
  const { light, fonts } = useApp().theme;
  return (
    <View style={[styles.screen, { backgroundColor: light.background }]}>
      <PatternRule colors={[light.accent, light.emphasis]} />
      <Text style={[styles.title, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
        {title}
      </Text>
      <Text style={[styles.body, { color: light.textMuted, fontFamily: fonts.ui }]}>{body}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 16 },
  title: { fontSize: 30, textAlign: 'center' },
  body: { fontSize: 16, lineHeight: 24, textAlign: 'center', maxWidth: 320 },
});
