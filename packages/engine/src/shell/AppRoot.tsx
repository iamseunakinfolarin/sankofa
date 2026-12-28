import { useFonts } from 'expo-font';
import { Stack } from 'expo-router/stack';
import { StatusBar } from 'expo-status-bar';
import { AppProvider, type AppConfig } from '../config/app';

/** The root layout every app uses: fonts, config, the tabs, and the profile sheet. */
export function AppRoot({ app }: { app: AppConfig }) {
  const [loaded, error] = useFonts(app.fonts);
  if (!loaded && !error) return null;
  const { light, fonts } = app.theme;
  return (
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
      </Stack>
      <StatusBar style="auto" />
    </AppProvider>
  );
}
