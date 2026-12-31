import { Platform, Share } from 'react-native';

/** Opens the share sheet. In a desktop browser, which has none, the text is copied instead. */
export async function shareText(message: string): Promise<'shared' | 'copied' | 'failed'> {
  try {
    await Share.share({ message });
    return 'shared';
  } catch {
    if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !navigator.clipboard) return 'failed';
    return navigator.clipboard.writeText(message).then(
      () => 'copied' as const,
      () => 'failed' as const,
    );
  }
}

/** The permanent link of an item, or '' when the share site is not set up. */
export function shareLink(shareBaseUrl: string | undefined, type: string, slug: string): string {
  return shareBaseUrl ? `${shareBaseUrl.replace(/\/+$/, '')}/${type}/${slug}` : '';
}
