import { Platform, View } from 'react-native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, type AppConfig } from '../config/app';
import { useCountDayOpened } from '../device/day';

/** The root layout every app uses: fonts, config, the tabs, and the profile sheet. */
export function AppRoot({ app }: { app: AppConfig }) {
  useCountDayOpened();
  const [loaded, error] = useFonts(app.fonts);
  if (!loaded && !error) return null;
  const { light, dark, fonts } = app.theme;
  const content = (
    <AppProvider app={app}>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="profile"
          options={{
            presentation: 'modal',
            headerShown: true,
            title: 'Profile',
            headerStyle: { backgroundColor: light.background },
            headerTintColor: light.accent,
            headerTitleStyle: { fontFamily: fonts.display },
          }}
        />
        <Stack.Screen name="collection/[slug]" />
        <Stack.Screen name="story/[slug]" />
        <Stack.Screen name="short/[slug]" options={{ animation: 'fade' }} />
        <Stack.Screen name="proverbs" />
        <Stack.Screen name="proverb/[slug]" />
        <Stack.Screen name="phrases" />
        <Stack.Screen name="phrase/[slug]" />
        <Stack.Screen name="people" />
        <Stack.Screen name="person/[slug]" />
        <Stack.Screen name="facts" />
      </Stack>
      <StatusBar style="auto" />
    </AppProvider>
  );
  if (Platform.OS !== 'web') return content;
  // In a desktop browser, keep the app phone-shaped instead of stretching 9:16 video across the window.
  return (
    <View style={{ flex: 1, alignItems: 'center', backgroundColor: dark.background }}>
      <View style={{ flex: 1, width: '100%', maxWidth: 480 }}>{content}</View>
    </View>
  );
}
