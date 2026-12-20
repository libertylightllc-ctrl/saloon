/**
 * Home's Finish Setting Up steps (owner only; the database says which are done, dashboard_today). Release 2 Part B
 * added "add your Google review link" (migration 162): for a salon that had finished the first six, the card comes back
 * with that step only and a Not Now button, which hides it on this device for 7 days. Release 3.1 F: "Check Your
 * Services" also waits for the salon to look at its services (withServicesChecked).
 */
import type { Href } from 'expo-router';

import { cardHidden } from '@/features/webPush/cardDismiss';

import type { Dashboard } from './api';

export type SetupKey = keyof NonNullable<Dashboard['setup']>;

export const SETUP_STEPS: { key: SetupKey; href: Href }[] = [
  { key: 'services', href: '/services' },
  { key: 'staff', href: '/staff' },
  { key: 'tax', href: '/settings/branch' },
  { key: 'opening_cash', href: '/settings/branch' },
  { key: 'opening_stock', href: '/inventory/opening' },
  { key: 'suppliers', href: { pathname: '/purchases', params: { tab: 'suppliers' } } },
  { key: 'google_review', href: '/settings/branch' },
];

/** Steps added after salons had finished setting up. */
const LATER: ReadonlySet<SetupKey> = new Set<SetupKey>(['google_review']);

export interface SetupState {
  done: number;
  total: number;
  next: (typeof SETUP_STEPS)[number];
  /** Every first step is done and only a later one is left: the card came back, with Not Now. */
  returning: boolean;
}

/**
 * "Check Your Services" (Release 3.1 F): done once the salon has looked at its services (services_checked_at,
 * migration 173: a service changed, added or deleted, or Got It on the starter note), and it has a service on sale.
 * `checked` undefined: not known (it could not be read); the database's step stands.
 */
export function withServicesChecked(
  setup: Dashboard['setup'],
  checked: boolean | undefined,
): Dashboard['setup'] {
  if (!setup || checked === undefined) return setup;
  return { ...setup, services: setup.services && checked };
}

/** Where setup stands, or null when every step is done. */
export function setupState(setup: Dashboard['setup']): SetupState | null {
  if (!setup) return null;
  const next = SETUP_STEPS.find((s) => !setup[s.key]);
  if (!next) return null;
  return {
    done: SETUP_STEPS.filter((s) => setup[s.key]).length,
    total: SETUP_STEPS.length,
    next,
    returning: SETUP_STEPS.every((s) => LATER.has(s.key) || setup[s.key]),
  };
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
