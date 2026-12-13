import { Platform } from 'react-native';

/**
 * "This one is picked", for a choice drawn as a button (a chip, a day, a time, a category). Phones: the selected state
 * (VoiceOver and TalkBack read "selected"). Web: aria-pressed, the state ARIA allows on a button; aria-selected there is
 * only for tabs, options and grid cells (Lighthouse "[aria-*] attributes do not match their roles").
 */
export function chosenProps(chosen: boolean | undefined): { 'aria-selected'?: boolean } {
  return (Platform.OS === 'web' ? { 'aria-pressed': chosen } : { 'aria-selected': chosen }) as { 'aria-selected'?: boolean };
}
