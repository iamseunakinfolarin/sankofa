import type { ExpoConfig } from 'expo/config';

// The display name comes from one place: EXPO_PUBLIC_APP_NAME in .env.local at the top of the repo.
const name = process.env.EXPO_PUBLIC_APP_NAME;
if (!name) {
  throw new Error('EXPO_PUBLIC_APP_NAME is not set. Copy .env.example to .env.local at the top of the repo and fill it in.');
}

const config: ExpoConfig = {
  name,
  slug: 'sankofa',
  scheme: 'sankofa',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  // The identifier is permanent once the app is in a store.
  ios: { supportsTablet: false, bundleIdentifier: 'com.primesphere.sankofa' },
  android: {
    package: 'com.primesphere.sankofa',
    adaptiveIcon: {
      backgroundColor: '#F7F1E6',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' },
  plugins: ['expo-router', 'expo-video', 'expo-font', 'expo-image', 'expo-notifications'],
  experiments: { typedRoutes: false },
};

export default config;
