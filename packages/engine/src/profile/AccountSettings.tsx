import { useMemo, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAccount } from '../account/Account';
import { useApp } from '../config/app';
import { useAgeBand, useLinksOut } from '../device/age';

/** Profile's account part: sign-in for readers aged 13 and over, and the age answer. */
export function AccountSettings() {
  const app = useApp();
  const linksOut = useLinksOut();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const account = useAccount();
  const [band, setBand] = useAgeBand();
  const [confirming, setConfirming] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [answer, setAnswer] = useState('');
  // A sum most young children cannot do yet. It keeps a child from changing the age answer alone.
  const sum = useMemo(() => ({ a: 12 + Math.floor(Math.random() * 8), b: 6 + Math.floor(Math.random() * 4) }), [asking]);

  const kicker = [styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }];
  const box = [styles.box, { backgroundColor: light.surface, borderColor: light.border }];
  const text = { color: light.text, fontFamily: fonts.ui, fontSize: 15, lineHeight: 22 };
  const muted = { color: light.textMuted, fontFamily: fonts.ui, fontSize: 13, lineHeight: 19 };
  const link = { color: light.accent, fontFamily: fonts.uiBold, fontSize: 15, lineHeight: 22 };
  const outline = [styles.button, { borderColor: light.accent }];

  return (
    <View style={{ gap: 12 }}>
      {account.available ? (
        <>
          <Text style={kicker}>ACCOUNT</Text>
          <View style={box} testID="profile-account">
            {account.email === null ? (
              <>
                <Text style={text}>Sign in to keep your saves and your place, and bring them to your other phone.</Text>
                <Pressable onPress={() => router.push('/sign-in')} style={[styles.button, styles.filled, { backgroundColor: light.accent, borderColor: light.accent }]} accessibilityRole="button" testID="profile-sign-in">
                  <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 15 }}>Sign in with email</Text>
                </Pressable>
                <Text style={muted}>Optional. You can read and watch without an account.</Text>
              </>
            ) : (
              <>
                <Text style={text} testID="profile-email">Signed in as {account.email}</Text>
                <Text style={muted}>
                  {account.waiting ? 'No connection. Your changes are kept on this phone and will be sent later.' : 'Your saves and your place follow you to any phone you sign in on.'}
                </Text>
                <View style={styles.row}>
                  <Pressable onPress={() => void account.signOut()} style={outline} accessibilityRole="button" testID="profile-sign-out">
                    <Text style={link}>Sign out</Text>
                  </Pressable>
                  {!confirming ? (
                    <Pressable onPress={() => setConfirming(true)} style={outline} accessibilityRole="button" testID="profile-delete">
                      <Text style={[link, { color: light.emphasis }]}>Delete account</Text>
                    </Pressable>
                  ) : null}
                </View>
                {confirming ? (
                  <View style={{ gap: 10 }}>
                    <Text style={text}>This deletes your account and everything saved in it, now and for good. It cannot be undone.</Text>
                    <View style={styles.row}>
                      <Pressable
                        onPress={async () => {
                          const failed = await account.deleteAccount();
                          setProblem(failed);
                          if (!failed) setConfirming(false);
                        }}
                        style={[styles.button, styles.filled, { backgroundColor: light.emphasis, borderColor: light.emphasis }]}
                        accessibilityRole="button"
                        testID="profile-delete-confirm"
                      >
                        <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 15 }}>Delete everything</Text>
                      </Pressable>
                      <Pressable onPress={() => setConfirming(false)} style={outline} accessibilityRole="button">
                        <Text style={link}>Keep my account</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
                {problem ? <Text style={[muted, { color: light.emphasis }]} accessibilityRole="alert">{problem}</Text> : null}
                <Text style={muted}>Signing out removes your saves and progress from this phone. They stay in your account.</Text>
              </>
            )}
          </View>
        </>
      ) : null}

      <Text style={kicker}>AGE</Text>
      <View style={box} testID="profile-age">
        <Text style={text}>This app is set up for {band === '13_plus' ? 'age 13 and over' : 'under 13'}.</Text>
        {account.email !== null ? (
          <Text style={muted}>Sign out to change this.</Text>
        ) : band === '13_plus' ? (
          <Text onPress={() => setBand(null)} style={link} accessibilityRole="button" testID="age-change">
            Change
          </Text>
        ) : !asking ? (
          <Text
            onPress={() => {
              setAnswer('');
              setAsking(true);
            }}
            style={link}
            accessibilityRole="button"
            testID="age-change"
          >
            Change (ask a grown-up)
          </Text>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={text} testID="grown-up-question">
              For a grown-up: what is {sum.a} × {sum.b}?
            </Text>
            <View style={styles.row}>
              <TextInput
                value={answer}
                onChangeText={(t) => setAnswer(t.replace(/\D/g, '').slice(0, 4))}
                keyboardType="number-pad"
                inputMode="numeric"
                style={[styles.input, { color: light.text, borderColor: light.accent, fontFamily: fonts.ui }]}
                accessibilityLabel="Answer"
                testID="grown-up-answer"
              />
              <Pressable
                onPress={() => {
                  if (Number(answer) === sum.a * sum.b) setBand(null);
                  // A wrong answer gets a new sum, not a second try at the same one.
                  setAsking(false);
                }}
                style={outline}
                accessibilityRole="button"
                testID="grown-up-check"
              >
                <Text style={link}>Continue</Text>
              </Pressable>
            </View>
          </View>
        )}
      </View>

      {app.legal.privacyUrl || app.legal.termsUrl ? (
        <>
          <Text style={kicker}>ABOUT</Text>
          <View style={box} testID="profile-legal">
            {(
              [
                ['Privacy policy', app.legal.privacyUrl],
                ['Terms', app.legal.termsUrl],
              ] as const
            ).map(([label, url]) =>
              !url ? null : linksOut ? (
                <Text key={label} style={link} accessibilityRole="link" onPress={() => void Linking.openURL(url)}>
                  {label}
                </Text>
              ) : (
                // Kid-safe mode has no links out of the app: the address is shown for a grown-up to read.
                <Text key={label} style={muted}>
                  {label}: {url.replace(/^https?:\/\//, '')}
                </Text>
              ),
            )}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, letterSpacing: 1.4, marginTop: 12 },
  box: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 10 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10 },
  button: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
  filled: {},
  input: { width: 96, height: 40, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, fontSize: 16 },
});
