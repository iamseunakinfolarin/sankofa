import { View } from 'react-native';

/**
 * A thin geometric divider: a row of small diamonds in two colours. Drawn for
 * this app, with the rhythm of strip-woven cloth. Used as a rule, never as wallpaper.
 */
export function PatternRule({ colors, count = 9 }: { colors: [string, string]; count?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 7, alignItems: 'center' }} accessible={false}>
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{
            width: i % 3 === 1 ? 9 : 6,
            height: i % 3 === 1 ? 9 : 6,
            backgroundColor: colors[i % 2],
            transform: [{ rotate: '45deg' }],
          }}
        />
      ))}
    </View>
  );
}
