import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useAccount } from '../account/Account';
import { useApp } from '../config/app';
import { useKidSafe } from '../device/age';
import { manageUrl, storeName } from '../subscription/purchases';

/** Profile: whether the reader is subscribed, and the way to subscribe or manage it. Not shown in kid-safe mode. */
export function SubscriptionSettings() {
  const { light, fonts } = useApp().theme;
  const router = useRouter();
  const account = useAccount();
  if (useKidSafe() || !account.available) return null;
  const { subscribed, endsAt } = account.access;
  const until = endsAt && endsAt !== 'infinity' ? new Date(endsAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  return (
    <View testID="profile-subscription">
      <Text style={[styles.kicker, { color: light.emphasis, fontFamily: fonts.uiBold }]}>SUBSCRIPTION</Text>
      <View style={[styles.box, { backgroundColor: light.surface, borderColor: light.border }]}>
        <Text style={{ color: light.text, fontFamily: fonts.ui, fontSize: 16, lineHeight: 22 }}>
          {subscribed ? `You are subscribed.${until ? ` Your current period runs to ${until}.` : ''}` : 'You are on the free plan.'}
        </Text>
        {subscribed ? (
          manageUrl ? (
            <Pressable onPress={() => void Linking.openURL(manageUrl)} style={[styles.button, { borderColor: light.accent }]} accessibilityRole="link" testID="profile-manage">
              <Text style={{ color: light.accent, fontFamily: fonts.uiBold, fontSize: 14 }}>Manage in {storeName}</Text>
            </Pressable>
          ) : null
        ) : (
          <Pressable onPress={() => router.push('/paywall')} style={[styles.button, { borderColor: light.accent, backgroundColor: light.accent }]} accessibilityRole="button" testID="profile-subscribe">
            <Text style={{ color: light.background, fontFamily: fonts.uiBold, fontSize: 14 }}>See the subscription</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  kicker: { fontSize: 11, letterSpacing: 1.4, marginTop: 12, marginBottom: 10 },
  box: { padding: 16, borderRadius: 12, borderWidth: 1, gap: 10 },
  button: { height: 40, paddingHorizontal: 16, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center', alignSelf: 'flex-start' },
});
