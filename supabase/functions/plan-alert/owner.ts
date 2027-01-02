// Emails to a salon owner when the console answers their plan request (owner's brief C4): a payment recorded, free
// time or a pilot offered, or the request declined with the team's message. And to someone who signed up but has no
// salon (C7): a reminder to set it up, or the warning that the account will be deleted. And when a card payment is
// disputed (console Part 2.4): the salon works 7 more days. And when billing is switched on with notice (Part 2.5):
// free until a date. And before a closed salon's data is deleted (Part 3.2 / 3.3). In their language, with the app's
// own words (../_shared/ownerEmailText.ts, made from the app's translations). Nothing else at run time, so the app's
// tests can check it too (owner.test.ts).
import type { OWNER_EMAIL_TEXT } from '../_shared/ownerEmailText.ts';
import { plainName } from '../_shared/plainName.ts';

export type OwnerEmailTexts = (typeof OWNER_EMAIL_TEXT)[keyof typeof OWNER_EMAIL_TEXT];

export interface OwnerEmail {
  id: string;
  kind:
    | 'plan_activated'
    | 'plan_offer'
    | 'plan_declined'
    | 'setup_reminder'
    | 'account_delete_warning'
    | 'payment_failed'
    | 'billing_notice'
    | 'salon_delete'
    | 'salon_retention'
    | 'free_ending'
    | 'plan_ending';
  /** joined: the day they signed up; delete_on: the day the account (C7) or the closed salon's data (Part 3.2) goes;
   *  months: how long a closed salon's data is kept (3.3); step: 14 or 3, and days: how many are left now. */
  data: { until?: string; days?: number; step?: number; months?: number; pilot?: boolean; message?: string; joined?: string; delete_on?: string };
  language: string;
  /** None for someone with no salon (C7). */
  salon: string | null;
  owner_name: string | null;
  /** The owner's email now; none when the account was deleted. */
  email: string | null;
}

const fill = (s: string, vars: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');

/** "28 December 2026" in the owner's language (day first in English, as the app), with Western digits as the app. */
export function longDate(day: string, language: string): string {
  return new Intl.DateTimeFormat(`${language === 'en' ? 'en-GB' : language}-u-nu-latn`, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${day}T00:00:00Z`),
  );
}

const WHICH = {
  plan_activated: 'planActivated',
  plan_declined: 'planDeclined',
  setup_reminder: 'setupReminder',
  account_delete_warning: 'deleteWarning',
  payment_failed: 'paymentFailed',
  billing_notice: 'billingNotice',
  salon_delete: 'salonDelete',
  salon_retention: 'salonRetention',
} as const;

/** Before a plan ends (owner, 1 Jan 2027): it comes from the team, so the answer goes to a person. */
export const fromTeam = (kind: OwnerEmail['kind']) => kind === 'free_ending' || kind === 'plan_ending';

export function ownerEmailMessage(e: OwnerEmail, texts: OwnerEmailTexts, app = 'Saloqo', link = 'https://www.saloqo.com'): { subject: string; text: string } {
  const which: { subject: string; body: string; again?: string; keep?: string } =
    e.kind === 'plan_offer' ? (e.data.pilot ? texts.planPilot : texts.planFree)
    : e.kind === 'free_ending' ? (e.data.step === 3 ? texts.freeEnding3 : texts.freeEnding14)
    : e.kind === 'plan_ending' ? (e.data.step === 3 ? texts.planEnding3 : texts.planEnding14)
    : texts[WHICH[e.kind]];
  const date = (day?: string) => (day ? longDate(day, e.language) : '');
  const left = ({ 1: 'one', 2: 'two' } as const)[e.data.days as 1 | 2] ?? 'three';
  const vars = {
    app,
    link,
    // Typed at sign-up, maybe with somebody else's address: never a link in our email.
    salon: plainName(e.salon),
    name: plainName(e.owner_name),
    path: texts.path,
    days: String(e.data.days ?? ''),
    inDays: texts.inDays[left],
    until: date(e.data.until),
    joined: date(e.data.joined),
    date: date(e.data.delete_on),
    months: String(e.data.months ?? ''),
  };
  // The team's message goes with an offer or a decline; a payment's note is the team's own.
  const message = e.kind === 'plan_offer' || e.kind === 'plan_declined' ? (e.data.message?.trim() ?? null) : null;
  return {
    subject: fill(which.subject, vars),
    text: [
      e.owner_name ? fill(texts.hello, vars) : texts.helloNoName,
      fill(which.body, vars),
      ...(message ? [message] : []),
      ...(which.again ? [fill(which.again, vars)] : []),
      // Straight to Plan & Billing, after signing in (owner, 2 Jan 2027).
      ...(fromTeam(e.kind) ? [fill(texts.choose, vars)] : []),
      ...(which.keep ? [fill(which.keep, vars)] : []),
      texts.reply,
      fill(fromTeam(e.kind) ? texts.team : texts.signOff, vars),
    ].join('\n\n'),
  };
}

/** The connection was never made, so the email service cannot have taken the email: it may be sent again later. */
export const neverArrived = (e: unknown) =>
  /dns|resolve|refused|unreachable|tcp connect/i.test(`${e instanceof Error ? `${e.message} ${String(e.cause ?? '')}` : e}`);

/**
 * The number of an email to an owner: with a second try under the same number the email service sends it only once (it
 * remembers a number for 24 hours). The words change with the days that are left, so the number does too.
 */
export const tryNumber = (e: OwnerEmail) => `owner-${e.id}-${e.data.days ?? e.data.delete_on ?? 0}`;

/** The email service's own limit for the day or the month, not its "too many at once". */
export const limitReached = (answer: string) => /(daily|monthly)_quota_exceeded/.test(answer);
