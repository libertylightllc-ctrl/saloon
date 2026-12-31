/**
 * The Home alerts card's Not Now (the owner's Web Push brief, 16 Dec 2026): hidden on this device for 7 days, then it
 * comes back. Kept per person, in this browser only.
 */
export const CARD_BACK_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

const key = (memberId: string) => `sq_alerts_card_${memberId}`;

/** Hidden while Not Now was tapped less than 7 days ago. */
export function cardHidden(dismissedAt: number | null, now: number): boolean {
  return dismissedAt !== null && now - dismissedAt < CARD_BACK_AFTER_MS;
}

export function readDismissed(memberId: string): number | null {
  try {
    const value = Number(globalThis.localStorage?.getItem(key(memberId)));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Remembers Not Now. Where storage is refused (a private window) the card stays hidden until Home opens again. */
export function writeDismissed(memberId: string, now: number): void {
  try {
    globalThis.localStorage?.setItem(key(memberId), String(now));
  } catch {
    // Nothing to keep it in.
  }
}
