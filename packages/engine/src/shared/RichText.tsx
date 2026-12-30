import { Text, type StyleProp, type TextStyle } from 'react-native';

type Span = { text: string; bold?: boolean; italic?: boolean };

/** Splits story text into plain, **bold** and *italic* runs. */
export function parseSpans(text: string): Span[] {
  const spans: Span[] = [];
  const pattern = /\*\*([^*]+)\*\*|\*([^*]+)\*/g;
  let last = 0;
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    if (match.index > last) spans.push({ text: text.slice(last, match.index) });
    spans.push(match[1] ? { text: match[1], bold: true } : { text: match[2]!, italic: true });
    last = match.index + match[0].length;
  }
  if (last < text.length) spans.push({ text: text.slice(last) });
  return spans;
}

/** The same text with the marks removed, for sharing and saving. */
export function plainText(text: string): string {
  return parseSpans(text).map((span) => span.text).join('');
}

export function RichText({
  text,
  style,
  fonts,
}: {
  text: string;
  style: StyleProp<TextStyle>;
  fonts: { regular: string; bold: string; italic: string };
}) {
  return (
    <Text style={[{ fontFamily: fonts.regular }, style]}>
      {parseSpans(text).map((span, i) =>
        span.bold || span.italic ? (
          <Text key={i} style={{ fontFamily: span.bold ? fonts.bold : fonts.italic }}>
            {span.text}
          </Text>
        ) : (
          span.text
        ),
      )}
    </Text>
  );
}
