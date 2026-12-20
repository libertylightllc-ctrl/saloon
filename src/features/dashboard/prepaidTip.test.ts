/**
 * Home's one-time card "New: Packages, Memberships And Loyalty" (Release 3.1 Part A, owner's choice 7): the owner sees
 * it until a package, membership or loyalty is set up, or Not Now, which closes it on this device for good.
 */
import {
  dismissPrepaidTip,
  prepaidTipDismissed,
  showsPrepaidTip,
  type PrepaidSetUp,
} from './prepaidTip';

const nothing: PrepaidSetUp = { packages: 0, memberships: 0, stampsOn: false, pointsOn: false };

describe('the card', () => {
  it('shows to the owner while nothing is set up', () => {
    expect(showsPrepaidTip({ owner: true, setUp: nothing, dismissed: false })).toBe(true);
  });

  it('is gone once a package, a membership, stamps or points are set up', () => {
    for (const setUp of [
      { ...nothing, packages: 1 },
      { ...nothing, memberships: 2 },
      { ...nothing, stampsOn: true },
      { ...nothing, pointsOn: true },
    ])
      expect(showsPrepaidTip({ owner: true, setUp, dismissed: false })).toBe(false);
  });

  it('never shows to anyone else, after Not Now, or while still loading', () => {
    expect(showsPrepaidTip({ owner: false, setUp: nothing, dismissed: false })).toBe(false);
    expect(showsPrepaidTip({ owner: true, setUp: nothing, dismissed: true })).toBe(false);
    expect(showsPrepaidTip({ owner: true, setUp: undefined, dismissed: false })).toBe(false);
  });
});

describe('Not Now', () => {
  const store = new Map<string, string>();
  beforeAll(() => {
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
  });
  afterAll(() => {
    delete (globalThis as { localStorage?: unknown }).localStorage;
  });

  it('closes it for this person on this device for good', () => {
    const now = Date.UTC(2026, 11, 20, 10);
    expect(prepaidTipDismissed('m1')).toBe(false);
    dismissPrepaidTip('m1', now);
    expect(prepaidTipDismissed('m1')).toBe(true);
    expect(prepaidTipDismissed('m2')).toBe(false);
  });

  it('is not kept where there is no storage (the card comes back when Home opens again)', () => {
    const saved = (globalThis as { localStorage?: unknown }).localStorage;
    delete (globalThis as { localStorage?: unknown }).localStorage;
    dismissPrepaidTip('m3', 1);
    expect(prepaidTipDismissed('m3')).toBe(false);
    (globalThis as { localStorage?: unknown }).localStorage = saved;
  });
});
