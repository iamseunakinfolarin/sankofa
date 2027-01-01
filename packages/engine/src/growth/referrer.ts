import { Platform } from 'react-native';
import * as Application from 'expo-application';

/** What Google Play says brought this install, as "utm_source=...&utm_campaign=...". Android only; '' elsewhere. */
export async function installReferrer(): Promise<string> {
  if (Platform.OS !== 'android') return '';
  try {
    return await Application.getInstallReferrerAsync();
  } catch {
    return '';
  }
}
