/**
 * The Member badge (Release 3.1, part H 30; choice 3): green "Member" while the membership is Active; otherwise its
 * state in the membership bar's words, so the colour is never the only sign (owner, 20 Dec 2026) — amber "Due Soon",
 * orange "Grace Period", red "Paused" (not paid after its grace days) — and a travel pause in grey, "Paused Until 10
 * Jan" ("Paused" while its last day is unknown).
 */
import type { BusinessDate } from '@/lib/dates';
import type { Tone } from '@/theme';

export type MemberState = 'active' | 'due_soon' | 'grace' | 'paused' | 'held';

/** One customer's membership for the badge (customer_member_status): a running one first. */
export interface MemberStatus {
  customer_id: string;
  membership_id: string;
  name: string;
  state: MemberState;
  /** The last paused day, while a pause covers today. */
  held_until: BusinessDate | null;
}

export const MEMBER_TONE: Record<MemberState, Tone> = {
  active: 'success',
  due_soon: 'warning',
  grace: 'orange',
  paused: 'error',
  held: 'neutral',
};

/** The words of each state, as the membership bar says them: the badge's words when not Active. */
export const MEMBER_STATE_KEY = {
  active: 'prepaid.common.statusActive',
  due_soon: 'status.due_soon',
  grace: 'prepaid.common.gracePeriod',
  paused: 'prepaid.common.paused',
  held: 'prepaid.common.paused',
} as const satisfies Record<MemberState, string>;

export interface MemberBadgeLook {
  tone: Tone;
  /** "Member" while Active, the state's words otherwise, or "Paused Until {{date}}" for a travel pause with its last
   *  day known. */
  label: 'customers.member' | (typeof MEMBER_STATE_KEY)[MemberState] | 'prepaid.common.pausedUntil';
  /** The last paused day, for the label. */
  date: BusinessDate | null;
  stateKey: (typeof MEMBER_STATE_KEY)[MemberState];
}

export function memberBadge(s: Pick<MemberStatus, 'state' | 'held_until'>): MemberBadgeLook {
  const held = s.state === 'held' && Boolean(s.held_until);
  const words = s.state === 'active' ? undefined : MEMBER_STATE_KEY[s.state];
  return {
    tone: MEMBER_TONE[s.state] ?? 'neutral',
    label: held ? 'prepaid.common.pausedUntil' : (words ?? 'customers.member'),
    date: held ? s.held_until : null,
    stateKey: MEMBER_STATE_KEY[s.state] ?? 'prepaid.common.statusActive',
  };
}
