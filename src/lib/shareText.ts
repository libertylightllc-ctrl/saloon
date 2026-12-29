import { Platform, Share } from 'react-native';

/** Opens the share window with the text. A computer without one gets it copied: then the page says so. */
export async function shareText(text: string): Promise<'shared' | 'copied' | 'failed'> {
  if (Platform.OS === 'web' && typeof navigator.share !== 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return 'copied';
    } catch {
      return 'failed';
    }
  }
  // Closed without sending: nothing to say.
  await Share.share({ message: text }).catch(() => undefined);
  return 'shared';
}
