/**
 * Home's Getting Started (Help A to Z, Part 5): 11 counted steps from help_getting_started, then two worth setting up
 * too. A salon that had finished the old Finish Setting Up steps sees only the newer ones, with Not Now (7 days on this
 * device). Release 3.1 F: "Check Your Services" waits until the salon has looked at its services.
 */
import type { GettingStarted } from './api';
import {
  hideSetup,
  LATER_STEPS,
  setupHidden,
  setupState,
  SETUP_STEPS,
  withServicesChecked,
} from './setupSteps';

const all: GettingStarted = {
  details: true,
  services: true,
  staff: true,
  tax: true,
  opening_cash: true,
  opening_stock: true,
  suppliers: true,
  booking: true,
  google_review: true,
  first_sale: true,
  first_closing: true,
  prepaid: true,
  loyalty: true,
};
const none = Object.fromEntries(
  Object.keys(all).map((k) => [k, false]),
) as unknown as GettingStarted;
const step = (key: string) => [...SETUP_STEPS, ...LATER_STEPS].find((s) => s.key === key)!;

describe('Getting Started steps', () => {
  it('counts 11 steps in order, each with its screen, then the two later ones', () => {
    expect(SETUP_STEPS.map((s) => s.key)).toEqual([
      'details',
      'services',
      'staff',
      'tax',
      'opening_cash',
      'opening_stock',
      'suppliers',
      'booking',
      'google_review',
      'first_sale',
      'first_closing',
    ]);
    expect(step('details').href).toBe('/settings/branch');
    expect(step('booking').href).toBe('/settings/branch');
    expect(step('first_sale').href).toBe('/sale');
    expect(step('first_closing').href).toBe('/cash-closing');
    expect(LATER_STEPS.map((s) => [s.key, s.href])).toEqual([
      ['prepaid', '/settings/packages'],
      ['loyalty', '/settings/loyalty'],
    ]);
  });

  it('starts a new salon at its details, 0 of 11, without Not Now', () => {
    expect(setupState(none)).toEqual({
      done: 0,
      total: 11,
      next: step('details'),
      returning: false,
      extra: false,
    });
  });

  it('is gone when every step is done, and for people who get no steps', () => {
    expect(setupState(all)).toBeNull();
    expect(setupState(undefined)).toBeNull();
  });

  it('is a first setup while an old step is left, without Not Now', () => {
    const state = setupState({ ...all, staff: false, booking: false, first_sale: false })!;
    expect(state.next.key).toBe('staff');
    expect(state.done).toBe(8);
    expect(state.returning).toBe(false);
  });

  it('comes back for a salon that had finished the old steps, with only the new ones and Not Now', () => {
    const old = {
      ...all,
      details: false,
      booking: false,
      google_review: false,
      first_sale: false,
      first_closing: false,
    };
    expect(setupState(old)).toEqual({
      done: 6,
      total: 11,
      next: step('details'),
      returning: true,
      extra: false,
    });
    expect(setupState({ ...old, details: true })!.next.key).toBe('booking');
    expect(setupState({ ...old, details: true, booking: true })!.next.key).toBe('google_review');
    expect(setupState({ ...all, first_closing: false })).toMatchObject({
      done: 10,
      next: step('first_closing'),
      returning: true,
    });
  });

  it('on Starter, leaves out stock and suppliers (9 steps) and the two later steps', () => {
    const starter = (f: string) => ['stock', 'packages', 'loyalty'].includes(f);
    const left = { ...all, opening_stock: false, suppliers: false, prepaid: false, loyalty: false };
    expect(setupState(left, starter)).toBeNull();
    expect(setupState({ ...left, staff: false }, starter)).toMatchObject({ done: 8, total: 9, next: step('staff') });
  });

  it('after the 11, shows the two later steps as extra (not counted), with Not Now', () => {
    expect(setupState({ ...all, prepaid: false, loyalty: false })).toEqual({
      done: 11,
      total: 11,
      next: step('prepaid'),
      returning: true,
      extra: true,
    });
    expect(setupState({ ...all, loyalty: false })!.next.key).toBe('loyalty');
  });

  it('does not show the later steps while a counted step is left', () => {
    const state = setupState({ ...all, first_sale: false, prepaid: false, loyalty: false })!;
    expect(state.next.key).toBe('first_sale');
    expect(state.extra).toBe(false);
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

  it('keeps a salon whose services were not checked on a first setup, without Not Now', () => {
    const state = setupState(withServicesChecked({ ...all, google_review: false }, false))!;
    expect(state.next.key).toBe('services');
    expect(state.done).toBe(9);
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
