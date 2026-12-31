import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../config/app';
import { usePhrases } from '../data/daily';
import { useFavoriteLanguage, useStreak } from '../device/day';
import { remindersSupported, setReminder } from '../device/reminder';
import { useDeviceValue } from '../device/store';

type Reminder = { on: boolean; hour: number; minute: number };

const timeLabel = (r: Reminder) => new Date(2000, 0, 1, r.hour, r.minute).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Profile's daily settings: days opened, the favorite language, and the one optional reminder. */
export function DailySettings() {
  const app = useApp();
  const { light, fonts } = app.theme;
  const streak = useStreak();
  const [favorite, setFavorite] = useFavoriteLanguage();
  const phrases = usePhrases();
  const [reminder, saveReminder] = useDeviceValue<Reminder>('reminder', { on: false, hour: 8, minute: 0 });
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(timer);
  }, [note]);

  const languages =
    phrases.state.status === 'ready'
      ? [...new Map(phrases.state.data.map((p) => [p.language_code, p.language_name])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
      : [];

  const applyReminder = async (next: Reminder) => {
    saveReminder(next);
    try {
      // The wording never changes, so the reminder says nothing about the reader.
      const result = await setReminder(next, { title: app.name, body: "Today's story, proverb and phrase are ready." });
      if (result === 'denied') {
        saveReminder({ ...next, on: false });
        setNote("Notifications are turned off for this app in your phone's settings.");
      }
    } catch {
      saveReminder({ ...next, on: false });
      setNote('The reminder could not be set on this phone.');
    }
  };
  const shift = (minutes: number) => {
    const total = (reminder.hour * 60 + reminder.minute + minutes + 1440) % 1440;
    void applyReminder({ ...reminder, hour: Math.floor(total / 60), minute: total % 60 });
  };

  const kicker = [styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }];
  const box = [styles.box, { backgroundColor: light.surface, borderColor: light.border }];
  const text = { color: light.text, fontFamily: fonts.ui, fontSize: 15, lineHeight: 22 };
  const muted = { color: light.textMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 19 };

  return (
    <View style={{ gap: 12 }}>
      <Text style={kicker}>DAYS OPENED</Text>
      <View style={box} testID="profile-streak">
        <Text style={text}>
          {streak.total === 0
            ? 'No days yet.'
            : `${streak.total} ${streak.total === 1 ? 'day' : 'days'} opened${streak.run > 1 ? `, ${streak.run} in a row` : ''}.`}
        </Text>
        <Text style={muted}>Counted on this device.</Text>
      </View>

      {languages.length > 1 ? (
        <>
          <Text style={kicker}>FAVORITE LANGUAGE</Text>
          <View style={box}>
            <Text style={muted}>Today shows the phrase in your language first. The day's other phrase stays one tap below.</Text>
            <View style={styles.chips}>
              {[[null, 'None'] as const, ...languages].map(([code, name]) => {
                const on = favorite === code;
                return (
                  <Pressable
                    key={code ?? 'none'}
                    onPress={() => setFavorite(code)}
                    style={[styles.chip, { borderColor: light.accent, backgroundColor: on ? light.accent : 'transparent' }]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: on }}
                    testID={`favorite-${code ?? 'none'}`}
                  >
                    <Text style={{ color: on ? light.background : light.accent, fontFamily: fonts.uiBold, fontSize: 13 }}>{name}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </>
      ) : null}

      {remindersSupported ? (
        <>
          <Text style={kicker}>DAILY REMINDER</Text>
          <View style={box} testID="profile-reminder">
            <View style={styles.row}>
              <Text style={[text, { flex: 1 }]}>Remind me once a day</Text>
              <Switch
                value={reminder.on}
                onValueChange={(on) => void applyReminder({ ...reminder, on })}
                trackColor={{ true: light.accent, false: light.border }}
                accessibilityLabel="Remind me once a day"
              />
            </View>
            {reminder.on ? (
              <View style={styles.row}>
                <Text style={[text, { flex: 1 }]}>At {timeLabel(reminder)}</Text>
                <Pressable onPress={() => shift(-30)} hitSlop={8} style={[styles.step, { borderColor: light.accent }]} accessibilityRole="button" accessibilityLabel="Half an hour earlier">
                  <Ionicons name="remove" size={18} color={light.accent} />
                </Pressable>
                <Pressable onPress={() => shift(30)} hitSlop={8} style={[styles.step, { borderColor: light.accent }]} accessibilityRole="button" accessibilityLabel="Half an hour later">
                  <Ionicons name="add" size={18} color={light.accent} />
                </Pressable>
              </View>
            ) : null}
            <Text style={muted}>{note ?? 'Set on this phone only. Nothing is sent anywhere.'}</Text>
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, letterSpacing: 1.4, marginTop: 12 },
  box: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 36 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, height: 34, borderRadius: 17, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  step: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
