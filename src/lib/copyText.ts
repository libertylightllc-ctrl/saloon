import { Platform, Share } from 'react-native';

/** Copies words; where there is no clipboard (the phone apps) the share sheet opens. True when they were copied. */
export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS === 'web' && navigator.clipboard) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  await Share.share({ message: text });
  return false;
}
