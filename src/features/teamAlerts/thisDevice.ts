/**
 * "New Device" (2 Jan 2027): the website gives this browser a random number, and tells the salon's database once a day
 * that somebody of the team uses it. The database keeps only a scrambled form of the number. Never an address or a place,
 * and a sign-in never waits for it.
 */
import { Platform } from 'react-native';

import { deviceLabel } from '@/features/webPush/device';
import { supabase } from '@/lib/supabase';

const DEVICE_KEY = 'sq_device';
const TOLD_KEY = 'sq_device_told';

/** This browser's number, made on first use; null where nothing can be kept (each visit would look like a new device). */
export function thisDevice(): string | null {
  try {
    const known = window.localStorage.getItem(DEVICE_KEY);
    if (known && /^[0-9a-f]{32}$/.test(known)) return known;
    const made = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    window.localStorage.setItem(DEVICE_KEY, made);
    return window.localStorage.getItem(DEVICE_KEY) === made ? made : null;
  } catch {
    return null;
  }
}

/** Once a day for each person: what was told last, as "<person> <day>". */
export async function tellDevice(memberId: string, branchId: string, now = new Date()): Promise<void> {
  if (Platform.OS !== 'web') return;
  const device = thisDevice();
  if (!device) return;
  const told = `${memberId} ${now.toISOString().slice(0, 10)}`;
  try {
    if (window.localStorage.getItem(TOLD_KEY) === told) return;
    const { error } = await supabase.rpc('device_used', {
      p_branch: branchId,
      p_device: device,
      p_label: deviceLabel(navigator.userAgent, navigator.maxTouchPoints ?? 0),
    });
    if (!error) window.localStorage.setItem(TOLD_KEY, told);
  } catch {
    // Only for an alert: the next opening tries again.
  }
}
