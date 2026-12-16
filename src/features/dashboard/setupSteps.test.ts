/**
 * Home's Finish Setting Up (Release 2 Part B): the Google review step is the seventh; a salon that had finished the
 * first six sees the card again with only that step and Not Now, which hides it on this device for 7 days.
 */
import { hideSetup, setupHidden, setupState, SETUP_STEPS } from './setupSteps';

const all = { services: true, staff: true, tax: true, opening_cash: true, opening_stock: true, suppliers: true, google_review: true };

describe('setup steps', () => {
  it('has the Google review step last', () => {
    expect(SETUP_STEPS.map((s) => s.key)).toEqual(['services', 'staff', 'tax', 'opening_cash', 'opening_stock', 'suppliers', 'google_review']);
    expect(SETUP_STEPS[6]!.href).toBe('/settings/branch');
  });

  it('is gone when every step is done, and for people who get no steps', () => {
    expect(setupState(all)).toBeNull();
    expect(setupState(undefined)).toBeNull();
  });

  it('comes back for a salon that had finished, with Not Now', () => {
    expect(setupState({ ...all, google_review: false })).toEqual({ done: 6, total: 7, next: SETUP_STEPS[6], returning: true });
  });

  it('is a first setup while an earlier step is left, without Not Now', () => {
    const state = setupState({ ...all, staff: false, google_review: false })!;
    expect(state.next.key).toBe('staff');
    expect(state.done).toBe(5);
    expect(state.returning).toBe(false);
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

  it('hides the card for this person for 7 days', () => {
    const now = Date.UTC(2026, 11, 16, 10);
    expect(setupHidden('m1', now)).toBe(false);
    hideSetup('m1', now);
    expect(setupHidden('m1', now + 6 * 24 * 3600 * 1000)).toBe(true);
    expect(setupHidden('m1', now + 7 * 24 * 3600 * 1000)).toBe(false);
    expect(setupHidden('m2', now)).toBe(false);
  });
});
