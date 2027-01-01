import { appleAvailable } from './providers';
import { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useApp } from '../config/app';
import { Notice } from '../shared/Notice';
import { ScreenHeader } from '../shared/ScreenHeader';
import { useAccount } from './Account';

/** Sign in with an email address and a six-digit code. There is no password. */
export function SignInScreen() {
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const account = useAccount();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const leave = () => (router.canGoBack() ? router.back() : router.replace('/profile'));
  const run = async (action: () => Promise<string | null>, then: () => void) => {
    setBusy(true);
    setProblem(null);
    const failed = await action().catch(() => 'Something went wrong. Check your connection and try again.');
    setBusy(false);
    if (failed) setProblem(failed);
    else then();
  };
  const address = email.trim().toLowerCase();
  // Apple's sheet exists on iPhones only. Apple requires it wherever another company's sign-in is offered.
  const [withApple, setWithApple] = useState(false);
  useEffect(() => {
    if (app.signIn.apple) void appleAvailable().then(setWithApple);
  }, [app.signIn.apple]);
  const other = async (provider: 'apple' | 'google') => {
    setBusy(true);
    setProblem(null);
    const result = await account.signInWith(provider).catch(() => 'Something went wrong. Check your connection and try again.');
    setBusy(false);
    if (result === null) leave();
    else if (result) setProblem(result);
  };
  const outline = [styles.button, { backgroundColor: 'transparent', borderWidth: 1, borderColor: light.accent, opacity: busy ? 0.4 : 1 }];
  const input = [styles.input, { color: light.text, borderColor: light.accent, backgroundColor: light.surface, fontFamily: fonts.ui }];
  const button = (enabled: boolean) => [styles.button, { backgroundColor: light.accent, opacity: enabled && !busy ? 1 : 0.4 }];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: light.background }}>
      <ScreenHeader title="Profile" fallback="/profile" />
      {!account.available ? (
        // Kid-safe mode and the demo have no sign-in at all, even by typing this page's address.
        <Notice title="Sign-in is not available" body="You can read, watch and save without an account." />
      ) : (
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" testID="sign-in">
          <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
            {sentTo ? 'Enter the code' : 'Sign in'}
          </Text>
          {sentTo === null ? (
            <>
              <Text style={[styles.body, { color: light.text, fontFamily: fonts.ui }]}>
                Signing in keeps your saves and your place in each story, and brings them to your other phone. You do not need an account to read or watch.
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="Email address"
                placeholderTextColor={light.textMuted}
                keyboardType="email-address"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                style={input}
                accessibilityLabel="Email address"
                testID="sign-in-email"
              />
              <Pressable
                onPress={() => void run(() => account.requestCode(address), () => setSentTo(address))}
                disabled={busy || !/^\S+@\S+\.\S+$/.test(address)}
                style={button(/^\S+@\S+\.\S+$/.test(address))}
                accessibilityRole="button"
                testID="sign-in-send"
              >
                {busy ? <ActivityIndicator color={light.background} /> : <Text style={[styles.buttonText, { color: light.background, fontFamily: fonts.uiBold }]}>Email me a code</Text>}
              </Pressable>
              <Text style={[styles.small, { color: light.textMuted, fontFamily: fonts.ui }]}>
                Your account holds your email address and what you save and read. Nothing else. You can delete it at any time in Profile.
              </Text>
            </>
          ) : (
            <>
              <Text style={[styles.body, { color: light.text, fontFamily: fonts.ui }]}>We sent a six-digit code to {sentTo}.</Text>
              <TextInput
                value={code}
                onChangeText={(text) => setCode(text.replace(/\D/g, '').slice(0, 6))}
                placeholder="000000"
                placeholderTextColor={light.textMuted}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                style={[input, styles.code, { fontFamily: fonts.display }]}
                accessibilityLabel="Six-digit code"
                testID="sign-in-code"
              />
              <Pressable
                onPress={() => void run(() => account.verifyCode(sentTo, code), leave)}
                disabled={busy || code.length !== 6}
                style={button(code.length === 6)}
                accessibilityRole="button"
                testID="sign-in-verify"
              >
                {busy ? <ActivityIndicator color={light.background} /> : <Text style={[styles.buttonText, { color: light.background, fontFamily: fonts.uiBold }]}>Sign in</Text>}
              </Pressable>
              <Text
                onPress={() => {
                  setSentTo(null);
                  setCode('');
                  setProblem(null);
                }}
                style={[styles.small, { color: light.accent, fontFamily: fonts.uiBold }]}
                accessibilityRole="button"
              >
                Use a different email address
              </Text>
            </>
          )}
          {sentTo === null && (withApple || app.signIn.google) ? (
            <View style={{ gap: 10, marginTop: 6 }}>
              <Text style={[styles.small, { color: light.textMuted, fontFamily: fonts.ui }]}>Or</Text>
              {withApple ? (
                <Pressable onPress={() => void other('apple')} disabled={busy} style={outline} accessibilityRole="button" testID="sign-in-apple">
                  <Text style={[styles.buttonText, { color: light.accent, fontFamily: fonts.uiBold }]}>Continue with Apple</Text>
                </Pressable>
              ) : null}
              {app.signIn.google ? (
                <Pressable onPress={() => void other('google')} disabled={busy} style={outline} accessibilityRole="button" testID="sign-in-google">
                  <Text style={[styles.buttonText, { color: light.accent, fontFamily: fonts.uiBold }]}>Continue with Google</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
          {problem ? (
            <Text style={[styles.body, { color: light.emphasis, fontFamily: fonts.ui }]} accessibilityRole="alert" testID="sign-in-problem">
              {problem}
            </Text>
          ) : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { padding: 20, paddingTop: 8, gap: 16 },
  heading: { fontSize: 32, lineHeight: 38 },
  body: { fontSize: 16, lineHeight: 24 },
  small: { fontSize: 13, lineHeight: 19 },
  input: { height: 52, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 14, fontSize: 17 },
  code: { fontSize: 28, textAlign: 'center', letterSpacing: 6, height: 64 },
  button: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 17 },
});
