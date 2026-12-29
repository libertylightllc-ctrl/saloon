/**
 * The Home of a new salon (owner, 29 Dec 2026, design step 2): five things to do, each with Not Now, until all are done or put off,
 * the first sale is made, or someone is booked or waiting today. A salon at work never sees it. What is put off is remembered on this device; Getting Started on the
 * normal Home still names it.
 */
import type { Href } from 'expo-router';

import { can, type Role } from '@/lib/permissions';

import type { GettingStarted } from './api';

export type NewStep = 'type' | 'services' | 'team' | 'hours' | 'link';

export const NEW_STEPS: { key: NewStep; href: Href }[] = [
  { key: 'type', href: '/settings/branch' },
  { key: 'services', href: '/services' },
  { key: 'team', href: '/staff/form' },
  { key: 'hours', href: '/settings/hours' },
  { key: 'link', href: '/settings/branch' },
];

/** A manager sees all five steps and opens the ones their login may change; the others are the owner's (owner, 30 Dec 2026). */
export const mayDo = (key: NewStep, role: Role): boolean =>
  key === 'hours' ? can(role, 'manageHours') : can(role, key === 'services' ? 'manageServices' : key === 'team' ? 'manageStaff' : 'manageBranch');

/** Which are done, from Getting Started (the database's own answers) and the branch's usual hours. */
export function newSalonDone(steps: Pick<GettingStarted, 'services' | 'staff' | 'booking'>, hasHours: boolean): Record<NewStep, boolean> {
  return { type: true, services: steps.services, team: steps.staff, hours: hasHours, link: steps.booking };
}

/** Whether Home is the new salon's. */
export const isNewSalon = (firstSale: boolean, done: Record<NewStep, boolean>, putOff: readonly NewStep[]): boolean =>
  !firstSale && NEW_STEPS.some((s) => !done[s.key] && !putOff.includes(s.key));

const OFF = 'sq_new_home_off';
const key = (branchId: string) => `sq_new_home_${branchId}`;

/** What was put off here; null: the usual Home was chosen on this device. */
export function readPutOff(branchId: string): NewStep[] | null {
  try {
    if (globalThis.localStorage?.getItem(OFF)) return null;
    const saved: unknown = JSON.parse(globalThis.localStorage?.getItem(key(branchId)) ?? '[]');
    return NEW_STEPS.map((s) => s.key).filter((k) => Array.isArray(saved) && saved.includes(k));
  } catch {
    return [];
  }
}

const sold = (branchId: string) => `sq_sold_${branchId}`;

/** A salon that has sold once never waits for Getting Started before its Home shows. */
export function hasSold(branchId: string): boolean {
  try {
    return globalThis.localStorage?.getItem(sold(branchId)) === '1';
  } catch {
    return false;
  }
}
export function rememberSold(branchId: string): void {
  try {
    globalThis.localStorage?.setItem(sold(branchId), '1');
  } catch {
    // Asked again next time.
  }
}

export function savePutOff(branchId: string, steps: readonly NewStep[] | null): void {
  try {
    if (steps) globalThis.localStorage?.setItem(key(branchId), JSON.stringify(steps));
    else globalThis.localStorage?.setItem(OFF, '1');
  } catch {
    // Kept until Home opens again.
  }
}
