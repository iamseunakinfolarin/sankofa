import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useAccount } from '../account/Account';
import { useApp } from '../config/app';
import { useCached } from '../data/cache';
import { useKidSafe, useLinksOut } from '../device/age';
import { ScreenHeader } from '../shared/ScreenHeader';
import { buy, loadPlans, restore, storeName, type PlanId, type StorePlan } from './purchases';

type Counts = { stories: number; shorts: number; proverbs: number; phrases: number; people: number };

const money = (usd: number) => `$${usd.toFixed(2)}`;

/**
 * The subscription page. It says what a subscription adds, what it costs, when it
 * renews and how to cancel. Buying goes through the store; the server then grants access.
 */
export function PaywallScreen() {
  const app = useApp();
  const { light, fonts } = app.theme;
  const router = useRouter();
  const account = useAccount();
  const kidSafe = useKidSafe();
  const linksOut = useLinksOut();
  const counts = useCached<Counts | null>('library-counts', async (client) => {
    const { data, error } = await client.rpc('library_counts', {}, { get: true });
    if (error) throw new Error(error.message);
    return data as Counts;
  });
  const n = counts.state.status === 'ready' ? counts.state.data : null;

  const [plans, setPlans] = useState<StorePlan[] | null>(null);
  const [choice, setChoice] = useState<PlanId>('annual');
  const [busy, setBusy] = useState<null | 'buying' | 'waiting' | 'restoring'>(null);
  const [message, setMessage] = useState<string | null>(null);
  const signedIn = account.email !== null;

  useEffect(() => {
    let cancelled = false;
    if (signedIn) void loadPlans(app.productIds).then((found) => !cancelled && setPlans(found));
    else setPlans(null);
    return () => {
      cancelled = true;
    };
  }, [signedIn, app.productIds]);

  const annual = plans?.find((p) => p.id === 'annual');
  const monthly = plans?.find((p) => p.id === 'monthly');
  // The store's own price text when we have it; the app's configured prices otherwise.
  const annualPrice = annual?.price ?? money(app.prices.annualUsd);
  const monthlyPrice = monthly?.price ?? money(app.prices.monthlyUsd);
  const trialDays = annual ? annual.trialDays : app.prices.annualTrialDays;

  /** The server grants access when the store tells it. That takes a few seconds. */
  const waitForAccess = async () => {
    setBusy('waiting');
    for (let i = 0; i < 20; i++) {
      if (await account.refreshAccess()) return true;
      await new Promise((resolve) => setTimeout(resolve, 1500));
    }
    return false;
  };

  const subscribe = async () => {
    const plan = choice === 'annual' ? annual : monthly;
    if (!plan) return;
    setMessage(null);
    setBusy('buying');
    const result = await buy(plan);
    if (result === 'bought') {
      const granted = await waitForAccess();
      setMessage(granted ? null : 'Your purchase went through. It is taking longer than usual to unlock. Close and reopen the app in a minute.');
    } else if (result === 'failed') {
      setMessage('The purchase did not go through. You have not been charged.');
    }
    setBusy(null);
  };

  const restorePurchases = async () => {
    setMessage(null);
    setBusy('restoring');
    const asked = await restore();
    const granted = asked && (await waitForAccess());
    setMessage(granted ? null : 'No subscription was found for this store account.');
    setBusy(null);
  };

  const ui = { fontFamily: fonts.ui, color: light.text };
  const muted = { fontFamily: fonts.ui, color: light.textMuted };
  const adds: string[] = [
    n ? `All ${n.stories} stories, and every new one` : 'Every story, and every new one',
    'Shorts without a daily limit',
    n ? `The full archive: ${n.proverbs} proverbs and ${n.phrases} phrases with recordings` : 'The full archive of proverbs and phrases, with recordings',
    n && n.people > 1 ? `All ${n.people} Great Africans` : 'Every Great African',
  ];

  return (
    <View style={{ flex: 1, backgroundColor: light.background }}>
      <ScreenHeader title="Back" fallback="/" />
      <ScrollView contentContainerStyle={styles.content} testID="paywall">
        <Text style={[styles.heading, { color: light.accent, fontFamily: fonts.display }]} accessibilityRole="header">
          {account.access.subscribed ? 'You are subscribed' : `All of ${app.name}`}
        </Text>
        {account.access.subscribed ? (
          <Text style={[styles.body, ui]} testID="paywall-subscribed">
            Everything is open. Thank you for supporting this work.
          </Text>
        ) : (
          <Text style={[styles.body, ui]}>
            Today, the first story of every collection and {app.limits.freeShortsPerDay} Shorts a day are free, and stay free. A subscription adds:
          </Text>
        )}
        <View style={styles.adds}>
          {adds.map((line) => (
            <View key={line} style={styles.add}>
              <Ionicons name="checkmark" size={18} color={light.emphasis} />
              <Text style={[styles.addText, ui]}>{line}</Text>
            </View>
          ))}
        </View>

        {account.access.subscribed ? null : (
          <>
            <View style={styles.plans} accessibilityRole="radiogroup">
              {(['annual', 'monthly'] as const).map((id) => {
                const selected = choice === id;
                return (
                  <Pressable
                    key={id}
                    onPress={() => setChoice(id)}
                    style={[styles.plan, { backgroundColor: light.surface, borderColor: selected ? light.accent : light.border, borderWidth: selected ? 2 : 1 }]}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, checked: selected }}
                    aria-checked={selected}
                    testID={`plan-${id}`}
                  >
                    <Text style={[styles.planName, { color: light.text, fontFamily: fonts.uiBold }]}>{id === 'annual' ? 'Yearly' : 'Monthly'}</Text>
                    <Text style={[styles.planPrice, { color: light.accent, fontFamily: fonts.display }]}>
                      {id === 'annual' ? annualPrice : monthlyPrice}
                      <Text style={[styles.per, muted]}>{id === 'annual' ? ' a year' : ' a month'}</Text>
                    </Text>
                    {id === 'annual' && trialDays ? <Text style={[styles.planNote, { color: light.emphasis, fontFamily: fonts.uiBold }]}>{trialDays} days free first</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.terms, muted]} testID="paywall-terms">
              {choice === 'annual'
                ? `${trialDays ? `Free for ${trialDays} days, then ` : ''}${annualPrice} a year. It renews each year until you cancel.`
                : `${monthlyPrice} a month. It renews each month until you cancel.`}{' '}
              You can cancel at any time in your {storeName} account, and keep access until the end of the period you paid for.
            </Text>

            {kidSafe ? (
              <Text style={[styles.body, ui]} testID="paywall-kid">
                Subscribing is done by a grown-up, on their own phone.
              </Text>
            ) : !account.available || !app.productIds ? (
              <Text style={[styles.body, ui]} testID="paywall-unavailable">
                Subscribing is not available here yet.
              </Text>
            ) : !signedIn ? (
              <>
                <Text style={[styles.body, ui]}>A subscription belongs to an account, so it follows you to a new phone. Sign in first.</Text>
                <Pressable onPress={() => router.push('/sign-in')} style={[styles.button, { backgroundColor: light.accent }]} accessibilityRole="button" testID="paywall-sign-in">
                  <Text style={[styles.buttonText, { color: light.background, fontFamily: fonts.uiBold }]}>Sign in to subscribe</Text>
                </Pressable>
              </>
            ) : plans === null ? (
              <Text style={[styles.body, ui]} testID="paywall-no-store">
                The store cannot be reached from this build. Subscribing works in the app from the {storeName}.
              </Text>
            ) : (
              <>
                <Pressable
                  onPress={() => void subscribe()}
                  disabled={busy !== null}
                  style={[styles.button, { backgroundColor: light.accent, opacity: busy ? 0.5 : 1 }]}
                  accessibilityRole="button"
                  testID="paywall-buy"
                >
                  {busy === 'buying' || busy === 'waiting' ? (
                    <ActivityIndicator color={light.background} />
                  ) : (
                    <Text style={[styles.buttonText, { color: light.background, fontFamily: fonts.uiBold }]}>
                      {choice === 'annual' && trialDays ? `Start ${trialDays} days free` : 'Subscribe'}
                    </Text>
                  )}
                </Pressable>
                <Pressable onPress={() => void restorePurchases()} disabled={busy !== null} accessibilityRole="button" testID="paywall-restore">
                  <Text style={[styles.link, { color: light.accent, fontFamily: fonts.uiBold }]}>{busy === 'restoring' ? 'Looking…' : 'Restore a purchase'}</Text>
                </Pressable>
              </>
            )}
            {message ? (
              <Text style={[styles.body, { color: light.emphasis, fontFamily: fonts.ui }]} accessibilityLiveRegion="polite" testID="paywall-message">
                {message}
              </Text>
            ) : null}
          </>
        )}

        {linksOut && (app.legal.termsUrl || app.legal.privacyUrl) ? (
          <View style={styles.legal}>
            {app.legal.termsUrl ? (
              <Text style={[styles.link, { color: light.accent, fontFamily: fonts.ui }]} accessibilityRole="link" onPress={() => void Linking.openURL(app.legal.termsUrl!)}>
                Terms
              </Text>
            ) : null}
            {app.legal.privacyUrl ? (
              <Text style={[styles.link, { color: light.accent, fontFamily: fonts.ui }]} accessibilityRole="link" onPress={() => void Linking.openURL(app.legal.privacyUrl!)}>
                Privacy
              </Text>
            ) : null}
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: 22, paddingBottom: 60, gap: 14, maxWidth: 560, width: '100%', alignSelf: 'center' },
  heading: { fontSize: 34, lineHeight: 40 },
  body: { fontSize: 16, lineHeight: 24 },
  adds: { gap: 10, marginVertical: 4 },
  add: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  addText: { fontSize: 16, lineHeight: 22, flex: 1 },
  plans: { flexDirection: 'row', gap: 12, marginTop: 6 },
  plan: { flex: 1, padding: 14, borderRadius: 14, gap: 4, minHeight: 104 },
  planName: { fontSize: 13, letterSpacing: 0.4 },
  planPrice: { fontSize: 24, lineHeight: 30 },
  per: { fontSize: 13 },
  planNote: { fontSize: 13 },
  terms: { fontSize: 13, lineHeight: 19 },
  button: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
  buttonText: { fontSize: 16 },
  link: { fontSize: 15, paddingVertical: 8 },
  legal: { flexDirection: 'row', gap: 24, marginTop: 8 },
});
