/**
 * Home's Finish Setting Up (Release 2 Part B): the Google review step is the seventh; a salon that had finished the
 * first six sees the card again with only that step and Not Now, which hides it on this device for 7 days. Release 3.1
 * F: "Check Your Services" waits until the salon has looked at its services.
 */
import { hideSetup, setupHidden, setupState, SETUP_STEPS, withServicesChecked } from './setupSteps';

const all = {
  services: true,
  staff: true,
  tax: true,
  opening_cash: true,
  opening_stock: true,
  suppliers: true,
  google_review: true,
};

describe('setup steps', () => {
  it('has the Google review step last', () => {
    expect(SETUP_STEPS.map((s) => s.key)).toEqual([
      'services',
      'staff',
      'tax',
      'opening_cash',
      'opening_stock',
      'suppliers',
      'google_review',
    ]);
    expect(SETUP_STEPS[6]!.href).toBe('/settings/branch');
  });

  it('is gone when every step is done, and for people who get no steps', () => {
    expect(setupState(all)).toBeNull();
    expect(setupState(undefined)).toBeNull();
  });

  it('comes back for a salon that had finished, with Not Now', () => {
    expect(setupState({ ...all, google_review: false })).toEqual({
      done: 6,
      total: 7,
      next: SETUP_STEPS[6],
      returning: true,
    });
  });

  it('is a first setup while an earlier step is left, without Not Now', () => {
    const state = setupState({ ...all, staff: false, google_review: false })!;
    expect(state.next.key).toBe('staff');
    expect(state.done).toBe(5);
    expect(state.returning).toBe(false);
  });
});

describe('Check Your Services', () => {
  it('is done only once the services were checked, and a service is on sale', () => {
    expect(withServicesChecked(all, true)).toEqual(all);
    expect(withServicesChecked(all, false)).toEqual({ ...all, services: false });
    expect(withServicesChecked({ ...all, services: false }, true)).toEqual({
      ...all,
      services: false,
    });
  });

  it('leaves the database step as it is when the check is not known, and nothing for people with no steps', () => {
    expect(withServicesChecked({ ...all, services: false }, undefined)).toEqual({
      ...all,
      services: false,
    });
    expect(withServicesChecked(all, undefined)).toEqual(all);
    expect(withServicesChecked(undefined, false)).toBeUndefined();
  });

  it('makes a new salon start at "check your services", as a first setup without Not Now', () => {
    const state = setupState(withServicesChecked({ ...all, google_review: false }, false))!;
    expect(state.next.key).toBe('services');
    expect(state.done).toBe(5);
    expect(state.returning).toBe(false);
  });

  it('is done for a salon set up before (its services were checked) and brings back only the Google review step', () => {
    expect(setupState(withServicesChecked({ ...all, google_review: false }, true))).toEqual({
      done: 6,
      total: 7,
      next: SETUP_STEPS[6],
      returning: true,
    });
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
