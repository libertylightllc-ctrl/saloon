// New salon alert (29 Dec 2026): one email to hello@saloqo.com for each Console alert, or one summary of a day that had more
// than 20 (migration 244). Only the salon's name, country, type, plan and the time; never a person, a phone or an email.
// The app's tests check it too (console.test.ts). A salon's name was typed by a stranger: it is made plain first.
import { plainName } from '../_shared/plainName.ts';
import { consoleSite } from './consoleSite.ts';

export interface ConsoleAlert {
  id: string;
  kind: string;
  /** When it happened. */
  at: string;
  salon?: string;
  code?: string;
  country?: string;
  type?: string;
  plan?: string;
  months?: number;
  test?: boolean;
}
export interface ConsoleEmail {
  email_id: string;
  summary: boolean;
  /** The day of a summary (Dubai): "2026-12-29". */
  day: string;
  alerts: ConsoleAlert[];
}

const KINDS: Record<string, string> = {
  new_salon: 'New salon',
  plan_chosen: 'Plan chosen',
  card_paid: 'Card payment',
  card_review: 'Card payment without a salon',
  card_unfinished: 'Payment started but not finished',
  card_disputed: 'Payment disputed',
  pilot: 'Pilot application',
};
const TYPES: Record<string, string> = {
  gents: "Men's Salon & Barbershop",
  ladies: "Women's Beauty Parlour",
  unisex: 'Unisex Salon',
  wellness: 'Beauty & Wellness Studio',
  pets: 'Pet Grooming Salon',
};
const PLANS: Record<string, string> = { starter: 'Starter', advanced: 'Advanced', team: 'Team', existing: 'Today’s price' };

const dubai = (at: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', ...options }).format(new Date(at));
/** "29 Dec 2026, 6:56 PM". */
function when(at: string): string {
  const day = dubai(at, { day: 'numeric', month: 'short', year: 'numeric' });
  const [hour = 0, minute = 0] = dubai(at, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).split(':').map(Number);
  return `${day}, ${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

function country(code: string): string {
  try {
    return new Intl.DisplayNames('en', { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
}
const kind = (a: ConsoleAlert) => `${a.test ? 'Test: ' : ''}${KINDS[a.kind] ?? a.kind}`;
const plan = (a: ConsoleAlert) =>
  [a.plan ? (PLANS[a.plan] ?? a.plan) : null, a.months ? `${a.months} ${a.months === 1 ? 'month' : 'months'}` : null].filter(Boolean).join(', ');

/** Where it opens in the Console. */
export function consoleLink(a: ConsoleAlert): string {
  if (a.kind === 'pilot') return `${consoleSite()}/console?tab=pilot`;
  return a.code ? `${consoleSite()}/console?tab=salons&salon=${encodeURIComponent(a.code)}` : `${consoleSite()}/console?tab=cards`;
}

export function consoleMessage(email: ConsoleEmail): { subject: string; text: string; button: { label: string; url: string } } {
  const e = { ...email, alerts: email.alerts.map((a) => ({ ...a, salon: plainName(a.salon) || undefined })) };
  if (e.summary) {
    const day = dubai(`${e.day}T12:00:00+04:00`, { day: 'numeric', month: 'short', year: 'numeric' });
    const url = `${consoleSite()}/console?tab=alerts`;
    return {
      subject: `${e.alerts.length} more Console alerts of ${day}`,
      text: [
        `More than 20 things happened on ${day}, so the rest come in this one email. Times are Dubai time.`,
        '',
        ...e.alerts.map((a) =>
          [`${when(a.at).split(', ')[1]}: ${kind(a)}`, a.salon, a.country ? country(a.country) : null, a.type ? (TYPES[a.type] ?? a.type) : null, plan(a)]
            .filter(Boolean)
            .join(' · '),
        ),
        '',
        `See them all: ${url}`,
      ].join('\n'),
      button: { label: 'Open the Console', url },
    };
  }
  const a = e.alerts[0]!;
  const url = consoleLink(a);
  const label = a.kind === 'pilot' ? 'Open the application' : a.code ? 'Open the salon' : 'Open Card Payments';
  return {
    subject: [kind(a), a.salon].filter(Boolean).join(': '),
    text: [
      ...(a.salon ? [`Salon: ${a.salon}`] : ['No salon matched this payment.']),
      ...(a.country ? [`Country: ${country(a.country)}`] : []),
      ...(a.type ? [`Salon type: ${TYPES[a.type] ?? a.type}`] : []),
      ...(plan(a) ? [`Plan: ${plan(a)}`] : []),
      `${a.kind === 'card_unfinished' ? 'Started' : 'When'}: ${when(a.at)} (Dubai time)`,
      ...(a.kind === 'card_unfinished' ? ['', 'The card may have been refused, or the page was closed. We are not told which.'] : []),
      '',
      `${label}: ${url}`,
    ].join('\n'),
    button: { label, url },
  };
}
