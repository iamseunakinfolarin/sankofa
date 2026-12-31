import { Linking, StyleSheet, Text, View } from 'react-native';
import type { SourceCitation } from '../data/shorts';
import { useLinksOut } from '../device/age';
import type { Palette } from '../theme/theme';

export function citation(source: SourceCitation): string {
  const who = [source.author, source.publisher].filter(Boolean).join(', ');
  return [who, source.year].filter(Boolean).join(', ');
}

/** Numbered sources. A source with a web address opens it, except in kid-safe mode, where nothing leads out of the app. */
export function SourceList({ sources, palette, fonts }: { sources: SourceCitation[]; palette: Palette; fonts: { ui: string; uiBold: string } }) {
  const linksOut = useLinksOut();
  return (
    <View style={styles.list}>
      {sources.map((source, i) => (
        <View key={`${source.title}-${i}`} style={styles.row}>
          <Text style={[styles.number, { color: palette.textMuted, fontFamily: fonts.ui }]}>{i + 1}.</Text>
          <View style={styles.text}>
            <Text
              style={[styles.title, { color: palette.text, fontFamily: fonts.uiBold }, source.url && linksOut ? styles.link : null]}
              onPress={source.url && linksOut ? () => void Linking.openURL(source.url!) : undefined}
              accessibilityRole={source.url && linksOut ? 'link' : undefined}
            >
              {source.title}
            </Text>
            {citation(source) ? (
              <Text style={[styles.detail, { color: palette.textMuted, fontFamily: fonts.ui }]}>{citation(source)}</Text>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12 },
  row: { flexDirection: 'row', gap: 8 },
  number: { fontSize: 14, lineHeight: 20, width: 20 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 14, lineHeight: 20 },
  link: { textDecorationLine: 'underline' },
  detail: { fontSize: 13, lineHeight: 18 },
});
