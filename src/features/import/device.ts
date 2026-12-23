/** What the import needs from the browser: a file, the phone's contacts, a fingerprint, and answers kept for later. */
import { Platform } from 'react-native';

import type { Source } from './api';
import type { Answers, RowResult, Setup } from './plan';

export interface Picked {
  name: string;
  bytes: Uint8Array;
}
export const canChooseFile = Platform.OS === 'web';

/** The browser's own file window; nothing when the person closes it. */
export function pickFile(accept: string): Promise<Picked | null> {
  return new Promise((done, failed) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.setAttribute('data-testid', 'file-input');
    input.addEventListener('cancel', () => {
      input.remove();
      done(null);
    });
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      input.remove();
      if (!file) return done(null);
      file.arrayBuffer().then((b) => done({ name: file.name, bytes: new Uint8Array(b) }), failed);
    });
    document.body.appendChild(input);
    input.click();
  });
}

interface ContactPicker {
  select: (what: string[], options: { multiple: boolean }) => Promise<{ name?: string[]; tel?: string[]; email?: string[] }[]>;
}
const picker = () => (Platform.OS === 'web' ? (globalThis.navigator as { contacts?: Partial<ContactPicker> } | undefined)?.contacts : undefined);
/** Chrome on Android has it; Safari on an iPhone and computers don't. */
export const canPickContacts = () => typeof picker()?.select === 'function';

export async function pickContacts() {
  const chosen = await (picker() as ContactPicker).select(['name', 'tel', 'email'], { multiple: true });
  return chosen.map((c) => ({ name: c.name?.[0]?.trim() ?? '', phones: [...new Set((c.tel ?? []).map((p) => p.trim()).filter(Boolean))], email: c.email?.[0] ?? '', birthday: '', note: '' }));
}

/** SHA-256 of the file, as 64 letters and digits. */
export async function fileMark(bytes: Uint8Array): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Everything the owner chose, to carry on after the page was closed. In this browser only, and gone once it is done. */
export interface Saved {
  mark: string;
  source: Source;
  setup: Setup;
  offersOk: boolean;
  answers: Answers;
  results: RowResult[];
  /** The clock when it was planned: a booking stays "to come" or "past" as it was shown. */
  now: string;
}
const key = (branchId: string) => `sq_import_${branchId}`;
export function saveAnswers(branchId: string, saved: Saved) {
  try {
    globalThis.localStorage?.setItem(key(branchId), JSON.stringify(saved));
  } catch {
    // Nothing to keep it in: carrying on after a closed page is then not offered.
  }
}
export function savedAnswers(branchId: string, mark: string): Saved | null {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(key(branchId)) ?? 'null') as Saved | null;
    return saved?.mark === mark ? saved : null;
  } catch {
    return null;
  }
}
export function forgetAnswers(branchId: string) {
  try {
    globalThis.localStorage?.removeItem(key(branchId));
  } catch {
    // Nothing was kept.
  }
}

/** Keeps the screen on while rows are sent, where the browser can. */
export async function stayAwake(): Promise<() => void> {
  try {
    const lock = await (globalThis.navigator as { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen');
    return () => void lock?.release().catch(() => undefined);
  } catch {
    return () => undefined;
  }
}
