import { NotoSerifDisplay_600SemiBold } from '@expo-google-fonts/noto-serif-display';
import { Inter_500Medium, Inter_700Bold } from '@expo-google-fonts/inter';
import { NotoSerif_400Regular, NotoSerif_400Regular_Italic, NotoSerif_700Bold } from '@expo-google-fonts/noto-serif';
import { defineApp } from '@prime-sphere/engine';

// Everything that makes this app Sankofa. A second Prime Sphere app copies this
// folder, changes this file and loads its own content.
export const app = defineApp({
  name: process.env.EXPO_PUBLIC_APP_NAME ?? '',
  initialTab: 'today',
  theme: {
    dark: {
      background: '#0E0B09',
      surface: '#1A1512',
      text: '#F4EEE4',
      textMuted: 'rgba(244,238,228,0.72)',
      accent: '#D99A2B', // ochre
      emphasis: '#B5482A',
      border: 'rgba(244,238,228,0.16)',
    },
    light: {
      background: '#F7F1E6', // paper
      surface: '#FFFFFF',
      text: '#1B1714', // ink
      textMuted: '#6B625A',
      accent: '#27306B', // indigo
      emphasis: '#B5482A', // laterite red
      border: '#E3D9C6',
    },
    fonts: {
      display: 'NotoSerifDisplay_600SemiBold',
      ui: 'Inter_500Medium',
      uiBold: 'Inter_700Bold',
      body: 'NotoSerif_400Regular',
      bodyItalic: 'NotoSerif_400Regular_Italic',
      bodyBold: 'NotoSerif_700Bold',
    },
  },
  // Every family was checked to contain Yoruba, Igbo and Hausa letters and tone marks
  // (Fraunces, the first choice for titles, lacks the Hausa hooked letters).
  fonts: {
    NotoSerifDisplay_600SemiBold,
    Inter_500Medium,
    Inter_700Bold,
    NotoSerif_400Regular,
    NotoSerif_400Regular_Italic,
    NotoSerif_700Bold,
  },
  backend: {
    supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL,
    supabasePublishableKey: process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    mediaBaseUrl: process.env.EXPO_PUBLIC_MEDIA_BASE_URL,
    shareBaseUrl: process.env.EXPO_PUBLIC_SHARE_BASE_URL,
  },
  minimumAccountAge: 13,
  // Subject to the legal check of the under-13 approach. Never used in kid-safe mode.
  hiddenSession: true,
  purchases: {
    iosApiKey: process.env.EXPO_PUBLIC_REVENUECAT_IOS_API_KEY,
    androidApiKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
  },
  // Set when the privacy policy and terms are published on the share site.
  legal: {},
  // For readers aged 13 and over only. Nothing is reported in kid-safe mode.
  crashReports: { dsn: process.env.EXPO_PUBLIC_SENTRY_DSN },
  // Switched on when the Apple and Google providers are set up in Supabase.
  signIn: { apple: false, google: false },
  limits: { freeShortsPerDay: 3 },
  prices: { monthlyUsd: 4.99, annualUsd: 39.99, annualTrialDays: 7 },
  // The ids the products are created with in App Store Connect and Google Play.
  productIds: { monthly: 'sankofa_monthly', annual: 'sankofa_annual' },
});
