import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useApp } from '../config/app';
import { ageBandFor, type AgeBand } from '../device/age';

/**
 * The age screen, shown once before anything else. It is neutral: it asks one
 * question and does not hint which answer leads where. The year typed is used
 * once, here, to choose the age group, and is then gone. It is never stored or sent.
 */
export function AgeScreen({ onAnswer }: { onAnswer: (band: AgeBand) => void }) {
  const app = useApp();
  const { light, fonts } = app.theme;
  const [year, setYear] = useState('');
  const thisYear = new Date().getFullYear();
  const value = Number(year);
  const valid = /^\d{4}$/.test(year) && value >= thisYear - 120 && value <= thisYear;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.screen, { backgroundColor: light.background }]} testID="age-screen">
      <View style={styles.box}>
        <Text style={[styles.name, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{app.name.toUpperCase()}</Text>
        <Text style={[styles.question, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
          What year were you born?
        </Text>
        <TextInput
          value={year}
          onChangeText={(text) => setYear(text.replace(/\D/g, '').slice(0, 4))}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={4}
          placeholder="Year"
          placeholderTextColor={light.textMuted}
          style={[styles.input, { color: light.text, borderColor: light.accent, fontFamily: fonts.display, backgroundColor: light.surface }]}
          accessibilityLabel="Year you were born"
          autoComplete="off"
          testID="age-year"
        />
        <Pressable
          onPress={() => valid && onAnswer(ageBandFor(value, app.minimumAccountAge))}
          disabled={!valid}
          style={[styles.button, { backgroundColor: light.accent, opacity: valid ? 1 : 0.4 }]}
          accessibilityRole="button"
          accessibilityState={{ disabled: !valid }}
          testID="age-continue"
        >
          <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 17 }}>Continue</Text>
        </Pressable>
        <Text style={[styles.note, { color: light.textMuted, fontFamily: fonts.ui }]}>
          This sets the app up for your age. The year is not kept or sent anywhere.
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  box: { width: '100%', maxWidth: 360, gap: 18 },
  name: { fontSize: 12, letterSpacing: 2 },
  question: { fontSize: 32, lineHeight: 40 },
  input: { height: 64, borderRadius: 14, borderWidth: 1.5, fontSize: 30, textAlign: 'center', letterSpacing: 4 },
  button: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  note: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
});
