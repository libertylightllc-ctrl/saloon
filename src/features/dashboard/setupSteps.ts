/**
 * Home's Getting Started card (owner only; Help A to Z, Part 5). The database says which steps are really done at this
 * branch (help_getting_started, migration 180). Eleven steps are counted ("x of 11"); after them, two more are worth
 * setting up (packages or memberships, loyalty) and are not counted. A salon that had finished the old Finish Setting
 * Up steps sees the card come back with only the new steps it still needs, with Not Now (hidden on this device for 7
 * days, the same rule as before). Release 3.1 F: "Check Your Services" also waits for the salon to look at its services
 * (withServicesChecked).
 */
import type { Href } from 'expo-router';

import type { LockedFeature } from '@/features/plan/api';
import { cardHidden } from '@/features/webPush/cardDismiss';

import type { GettingStarted } from './api';

export type SetupKey = keyof GettingStarted;

export interface SetupStep {
  key: SetupKey;
  href: Href;
}

/** The counted steps, in order. */
export const SETUP_STEPS: SetupStep[] = [
  { key: 'details', href: '/settings/branch' },
  { key: 'services', href: '/services' },
  { key: 'staff', href: '/staff' },
  { key: 'tax', href: '/settings/branch' },
  { key: 'opening_cash', href: '/settings/branch' },
  { key: 'opening_stock', href: '/inventory/opening' },
  { key: 'suppliers', href: { pathname: '/purchases', params: { tab: 'suppliers' } } },
  { key: 'booking', href: '/settings/branch' },
  { key: 'google_review', href: '/settings/branch' },
  { key: 'first_sale', href: '/sale' },
  { key: 'first_closing', href: '/cash-closing' },
];

/** Worth setting up once the counted steps are done; not counted. */
export const LATER_STEPS: SetupStep[] = [
  { key: 'prepaid', href: '/settings/packages' },
  { key: 'loyalty', href: '/settings/loyalty' },
];

/** What a step needs from the plan. */
const NEEDS: Partial<Record<SetupKey, readonly LockedFeature[]>> = {
  opening_stock: ['stock'],
  suppliers: ['stock'],
  prepaid: ['packages'],
  loyalty: ['loyalty'],
};

/** Steps added after salons had finished the old Finish Setting Up (Google review: Release 2; the rest: Part 5). */
const LATER: ReadonlySet<SetupKey> = new Set<SetupKey>([
  'details',
  'booking',
  'google_review',
  'first_sale',
  'first_closing',
]);

export interface SetupState {
  done: number;
  total: number;
  next: SetupStep;
  /** Every old step is done and only newer ones are left: the card came back, with Not Now. */
  returning: boolean;
  /** The counted steps are all done; `next` is one worth setting up too ("Also Worth Setting Up"), with Not Now. */
  extra: boolean;
}

/**
 * "Check Your Services" (Release 3.1 F): done once the salon has looked at its services (services_checked_at,
 * migration 173: a service changed, added or deleted, or Got It on the starter note), and it has a service on sale.
 * `checked` undefined: not known (it could not be read); the database's step stands.
 */
export function withServicesChecked<T extends { services: boolean }>(
  steps: T | undefined,
  checked: boolean | undefined,
): T | undefined {
  if (!steps || checked === undefined) return steps;
  return { ...steps, services: steps.services && checked };
}

/** Where Getting Started stands, or null when there is nothing left to show. */
export function setupState(
  steps: GettingStarted | undefined,
  locked: (feature: LockedFeature) => boolean = () => false,
): SetupState | null {
  if (!steps) return null;
  // Steps the plan does not include are not asked for or counted (Starter: 9 of the 11).
  const open = (s: SetupStep) => !NEEDS[s.key]?.some(locked);
  const counted = SETUP_STEPS.filter(open);
  const done = counted.filter((s) => steps[s.key]).length;
  const total = counted.length;
  const next = counted.find((s) => !steps[s.key]);
  if (next) {
    return {
      done,
      total,
      next,
      returning: counted.every((s) => LATER.has(s.key) || steps[s.key]),
      extra: false,
    };
  }
  const later = LATER_STEPS.find((s) => open(s) && !steps[s.key]);
  return later ? { done, total, next: later, returning: true, extra: true } : null;
}

const key = (memberId: string) => `sq_setup_card_${memberId}`;

/** Hidden while Not Now was tapped less than 7 days ago (the same rule as the alerts card). */
export function setupHidden(memberId: string, now: number): boolean {
  try {
    const value = Number(globalThis.localStorage?.getItem(key(memberId)));
    return cardHidden(Number.isFinite(value) && value > 0 ? value : null, now);
  } catch {
    return false;
  }
}

/** Remembers Not Now; where storage is refused the card stays hidden until Home opens again. */
export function hideSetup(memberId: string, now: number): void {
  try {
    globalThis.localStorage?.setItem(key(memberId), String(now));
  } catch {
    // Nothing to keep it in.
  }
}
