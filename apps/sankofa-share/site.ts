import path from 'node:path';
import { createSite } from '@prime-sphere/share-site';

// Everything that makes this share site Sankofa's. The settings use the same names as the app.
// Colours match apps/sankofa/src/sankofa.config.ts.
const fonts = path.join(process.cwd(), 'node_modules/@expo-google-fonts');

export const site = createSite({
  appName: process.env.EXPO_PUBLIC_APP_NAME ?? '',
  tagline: 'African history and culture: stories to read, Shorts to watch, something new every day.',
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
  supabasePublishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  mediaBaseUrl: process.env.EXPO_PUBLIC_MEDIA_BASE_URL,
  baseUrl: process.env.EXPO_PUBLIC_SHARE_BASE_URL,
  scheme: 'sankofa',
  colors: { background: '#F7F1E6', surface: '#FFFFFF', text: '#1B1714', textMuted: '#6B625A', accent: '#27306B', emphasis: '#B5482A', border: '#E3D9C6' },
  fonts: {
    display: path.join(fonts, 'noto-serif-display/600SemiBold/NotoSerifDisplay_600SemiBold.ttf'),
    body: path.join(fonts, 'noto-serif/400Regular/NotoSerif_400Regular.ttf'),
  },
  // Filled in when the store listings exist. None of these is a secret.
  ios: { bundleId: 'com.primesphere.sankofa', appStoreId: undefined, teamId: undefined, providerToken: undefined },
  android: { packageName: 'com.primesphere.sankofa', listed: false, sha256Fingerprints: [] },
});
