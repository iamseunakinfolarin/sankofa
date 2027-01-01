import { useRef, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions, type HostInstance } from 'react-native';
import { useApp } from '../config/app';
import { canShareImages, shareViewAsImage } from './capture';
import { shareText } from './share';

export type CardContent = {
  /** Small line above the words, such as "Yoruba proverb". */
  kicker: string;
  /** The words themselves. */
  text: string;
  /** A second line, such as the translation. */
  second?: string | null;
  /** Where the words are from, such as a story title. */
  credit?: string | null;
};

// Picture sizes in pixels. Square suits Instagram and WhatsApp, tall suits stories and statuses, wide suits X.
const SHAPES = [
  { id: 'square', label: 'Square', width: 1080, height: 1080 },
  { id: 'tall', label: 'Tall', width: 1080, height: 1920 },
  { id: 'wide', label: 'Wide', width: 1600, height: 900 },
] as const;

/** The picture: the words on the app's colours, with the app name small at the bottom. */
export function ShareCard({ content, width, height }: { content: CardContent; width: number; height: number }) {
  const app = useApp();
  const { light, fonts } = app.theme;
  const unit = Math.min(width, height) / 100;
  const length = content.text.length;
  const size = unit * (length > 220 ? 4.6 : length > 120 ? 5.6 : length > 60 ? 6.8 : 8.2);
  return (
    <View style={{ width, height, backgroundColor: light.background, padding: unit * 8, justifyContent: 'space-between' }} testID="share-card">
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: unit * 2.4, backgroundColor: light.accent }} />
      <Text style={{ color: light.emphasis, fontFamily: fonts.uiBold, fontSize: unit * 3, letterSpacing: unit * 0.4, textTransform: 'uppercase' }}>
        {content.kicker}
      </Text>
      <View>
        <Text style={{ color: light.accent, fontFamily: fonts.display, fontSize: size, lineHeight: size * 1.22 }}>{content.text}</Text>
        {content.second ? (
          <Text style={{ color: light.text, fontFamily: fonts.bodyItalic, fontSize: size * 0.58, lineHeight: size * 0.86, marginTop: unit * 3 }}>
            {content.second}
          </Text>
        ) : null}
        {content.credit ? (
          <Text style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: unit * 3, marginTop: unit * 3 }}>{content.credit}</Text>
        ) : null}
      </View>
      <Text style={{ color: light.text, fontFamily: fonts.display, fontSize: unit * 3.6 }}>{app.name}</Text>
    </View>
  );
}

/** Share as a picture, or as words with a link. Opens from a Share button. */
export function ShareSheet({ visible, onClose, content, message }: { visible: boolean; onClose: () => void; content: CardContent; message: string }) {
  const app = useApp();
  const { light, fonts } = app.theme;
  const window = useWindowDimensions();
  const [shapeId, setShapeId] = useState<(typeof SHAPES)[number]['id']>('square');
  const [note, setNote] = useState<string | null>(null);
  const card = useRef<HostInstance>(null);
  const shape = SHAPES.find((s) => s.id === shapeId)!;
  // The preview is the picture at a smaller scale; the saved picture has the full pixel size.
  const scale = Math.min((Math.min(window.width, 520) - 72) / shape.width, (window.height * 0.42) / shape.height);
  const width = Math.round(shape.width * scale);
  const height = Math.round(shape.height * scale);

  const sharePicture = async () => {
    setNote(null);
    if (!(await shareViewAsImage(card, shape.width, shape.height))) setNote('The picture could not be shared. Try sharing the words.');
  };
  const shareWords = async () => {
    const result = await shareText(message);
    if (result === 'shared') onClose();
    else setNote(result === 'copied' ? 'Copied' : 'Could not share');
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { backgroundColor: light.surface }]} testID="share-sheet">
        <View style={styles.preview}>
          <View ref={card} collapsable={false} style={{ borderRadius: 6, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: light.border }}>
            <ShareCard content={content} width={width} height={height} />
          </View>
        </View>
        <View style={styles.row}>
          {SHAPES.map((s) => {
            const on = s.id === shapeId;
            return (
              <Pressable
                key={s.id}
                onPress={() => setShapeId(s.id)}
                style={[styles.chip, { borderColor: light.accent, backgroundColor: on ? light.accent : 'transparent' }]}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                testID={`share-shape-${s.id}`}
              >
                <Text style={{ color: on ? light.background : light.accent, fontFamily: fonts.uiBold, fontSize: 13 }}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
        {canShareImages ? (
          <Pressable onPress={() => void sharePicture()} style={[styles.button, { backgroundColor: light.accent }]} accessibilityRole="button" testID="share-picture">
            <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 16 }}>Share as a picture</Text>
          </Pressable>
        ) : null}
        <Pressable
          onPress={() => void shareWords()}
          style={[styles.button, canShareImages ? { borderWidth: 1, borderColor: light.accent } : { backgroundColor: light.accent }]}
          accessibilityRole="button"
          testID="share-words"
        >
          <Text style={{ color: canShareImages ? light.accent : light.background, fontFamily: fonts.uiBold, fontSize: 16 }}>
            {canShareImages ? 'Share the words' : 'Share'}
          </Text>
        </Pressable>
        {note ? (
          <Text style={{ color: light.textMuted, fontFamily: fonts.ui, fontSize: 14, textAlign: 'center', marginTop: 10 }} testID="share-note">
            {note}
          </Text>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)' },
  sheet: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 28, borderTopLeftRadius: 20, borderTopRightRadius: 20 },
  preview: { alignItems: 'center', marginBottom: 16 },
  row: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 16 },
  chip: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 },
  button: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 10 },
});
