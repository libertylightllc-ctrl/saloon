/**
 * Home's one-time card "New: Packages, Memberships And Loyalty" (Release 3.1 Part A, owner's choice 7): for the owner,
 * until a package, membership or loyalty is set up, or Not Now is tapped. Not Now closes it on this device for good
 * (kept per person in this browser, like the other Home cards; where nothing can be kept it is closed until Home opens
 * again).
 */

/** What the salon has set up: packages and memberships ever made (on sale or stopped), and loyalty switched on. */
export interface PrepaidSetUp {
  packages: number;
  memberships: number;
  stampsOn: boolean;
  pointsOn: boolean;
}

/** Whether the card shows. `setUp` undefined: still loading (or unreadable), so it does not flash in. */
export function showsPrepaidTip({
  owner,
  setUp,
  dismissed,
}: {
  owner: boolean;
  setUp: PrepaidSetUp | undefined;
  dismissed: boolean;
}): boolean {
  if (!owner || dismissed || !setUp) return false;
  return setUp.packages === 0 && setUp.memberships === 0 && !setUp.stampsOn && !setUp.pointsOn;
}

const key = (memberId: string) => `sq_prepaid_tip_${memberId}`;

/** Not Now was tapped on this device. */
export function prepaidTipDismissed(memberId: string): boolean {
  try {
    return Boolean(globalThis.localStorage?.getItem(key(memberId)));
  } catch {
    return false;
  }
}

/** Remembers Not Now (when it was tapped, for anyone looking). */
export function dismissPrepaidTip(memberId: string, now: number): void {
  try {
    globalThis.localStorage?.setItem(key(memberId), String(now));
  } catch {
    // Nothing to keep it in.
  }
}
