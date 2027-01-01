import { Platform, View } from "react-native";
import { useFonts } from "expo-font";
import { Stack } from "expo-router/stack";
import { StatusBar } from "expo-status-bar";
import { AccountProvider } from "../account/Account";
import { GrowthTracker } from "../growth/Growth";
import { CrashReports } from "../crash/CrashReports";
import { AgeScreen } from "../account/AgeScreen";
import { AppProvider, type AppConfig } from "../config/app";
import { useAgeBand } from "../device/age";
import { useCountDayOpened } from "../device/day";

/** The root layout every app uses: fonts, config, the age screen, accounts, the tabs, and the profile sheet. */
export function AppRoot({ app }: { app: AppConfig }) {
  useCountDayOpened();
  const [loaded, error] = useFonts(app.fonts);
  const [band, setBand] = useAgeBand();
  // Nothing is shown until the fonts and the phone's saved answers have been read.
  if ((!loaded && !error) || band === undefined) return null;
  const { light, dark, fonts } = app.theme;
  const content = (
    <AppProvider app={app}>
      {band === null ? (
        // First launch: the age screen, and nothing else, until it is answered.
        <AgeScreen onAnswer={setBand} />
      ) : (
        <AccountProvider>
          <GrowthTracker />
          <CrashReports />
          <Stack screenOptions={{ headerShown: false }}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen
              name="profile"
              options={{
                presentation: "modal",
                headerShown: true,
                title: "Profile",
                headerStyle: { backgroundColor: light.background },
                headerTintColor: light.accent,
                headerTitleStyle: { fontFamily: fonts.display },
              }}
            />
            <Stack.Screen name="collection/[slug]" />
            <Stack.Screen name="story/[slug]" />
            <Stack.Screen name="short/[slug]" options={{ animation: "fade" }} />
            <Stack.Screen name="proverbs" />
            <Stack.Screen name="proverb/[slug]" />
            <Stack.Screen name="phrases" />
            <Stack.Screen name="phrase/[slug]" />
            <Stack.Screen name="people" />
            <Stack.Screen name="person/[slug]" />
            <Stack.Screen name="facts" />
            <Stack.Screen name="browse/[kind]/[slug]" />
            <Stack.Screen name="sign-in" />
            <Stack.Screen name="paywall" />
          </Stack>
        </AccountProvider>
      )}
      <StatusBar style="auto" />
    </AppProvider>
  );
  if (Platform.OS !== "web") return content;
  // In a desktop browser, keep the app phone-shaped instead of stretching 9:16 video across the window.
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        backgroundColor: dark.background,
      }}
    >
      <View style={{ flex: 1, width: "100%", maxWidth: 480 }}>{content}</View>
    </View>
  );
}
