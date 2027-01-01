import type { ExpoConfig } from 'expo/config';

// The display name comes from one place: EXPO_PUBLIC_APP_NAME in .env.local at the top of the repo.
const name = process.env.EXPO_PUBLIC_APP_NAME;
if (!name) {
  throw new Error('EXPO_PUBLIC_APP_NAME is not set. Copy .env.example to .env.local at the top of the repo and fill it in.');
}

// Share links open the app when it is installed. The share site must also name the app
// (its .well-known files), which needs the Apple team id and the Android signing fingerprint.
const shareHost = (() => {
  try {
    return process.env.EXPO_PUBLIC_SHARE_BASE_URL ? new URL(process.env.EXPO_PUBLIC_SHARE_BASE_URL).host : null;
  } catch {
    return null;
  }
})();
const linkedPaths = ['story', 'short', 'proverb', 'phrase', 'person'];

const config: ExpoConfig = {
  name,
  slug: 'sankofa',
  scheme: 'sankofa',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  // The identifier is permanent once the app is in a store.
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.primesphere.sankofa',
    usesAppleSignIn: true,
    // The app uses only the phone's standard encryption (HTTPS), which is exempt from export paperwork.
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
    ...(shareHost ? { associatedDomains: [`applinks:${shareHost}`] } : {}),
  },
  android: {
    package: 'com.primesphere.sankofa',
    ...(shareHost
      ? {
          intentFilters: [
            {
              action: 'VIEW',
              autoVerify: true,
              data: linkedPaths.map((kind) => ({ scheme: 'https', host: shareHost, pathPrefix: `/${kind}/` })),
              category: ['BROWSABLE', 'DEFAULT'],
            },
          ],
        }
      : {}),
    adaptiveIcon: {
      backgroundColor: '#F7F1E6',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
  },
  web: { bundler: 'metro', output: 'single', favicon: './assets/favicon.png' },
  plugins: [
    'expo-router',
    'expo-video',
    'expo-font',
    'expo-image',
    'expo-notifications',
    ['expo-splash-screen', { image: './assets/splash-icon.png', imageWidth: 200, resizeMode: 'contain', backgroundColor: '#F7F1E6' }],
    'expo-apple-authentication',
    'expo-web-browser',
    '@sentry/react-native',
  ],
  experiments: { typedRoutes: false },
};

export default config;
