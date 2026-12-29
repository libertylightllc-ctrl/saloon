// Copied by scripts/push-words.mjs from src/features/console/alertWords.ts: do not edit by hand.
// What a Console alert says (new salon alert, 29 Dec 2026), in the Console's list and on the phone: the event, the salon's
// name, its country and type, the plan and the time in Dubai. Never a person's name, phone or email. No imports: a checked
// copy goes to the alert sender (scripts/push-words.mjs).

export interface ConsoleAlertFacts {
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

/** A stranger typed the name: on one line, without the signs nobody sees that could turn the text around, and not too long. Neither the
 *  Console nor a phone reads code or links in it. */
export function shownName(name: string): string {
  const hidden =
    /[\u0000-\u001f\u007f-\u009f\u061c\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\s]+/g;
  const one = name.replace(hidden, ' ').trim();
  const signs = Array.from(one);
  return signs.length > 80 ? `${signs.slice(0, 79).join('').trimEnd()}…` : one;
}

type Translate = (key: string, values?: Record<string, unknown>) => string;

export function consoleAlertWords(
  a: ConsoleAlertFacts,
  t: Translate,
  write: { at: (iso: string) => string; country: (code: string) => string },
): { title: string; body: string } {
  const kind = t(`console.alerts.kinds.${a.kind}`);
  const plan = [
    a.plan ? t(`plan.names.${a.plan}`) : null,
    a.months ? t('console.plans.months', { count: a.months }) : null,
  ].filter(Boolean);
  return {
    title: a.test ? t('console.alerts.test', { what: kind }) : kind,
    body: [
      (a.salon && shownName(a.salon)) || t('console.alerts.noSalon'),
      a.country ? write.country(a.country) : null,
      a.type ? t(`auth.salonType.${a.type}`) : null,
      ...plan,
      t('console.alerts.dubai', { at: write.at(a.at) }),
    ]
      .filter(Boolean)
      .join(' · '),
  };
}

/** The salon in the Console, the Pilot page for an application, or Card Payments for money without a salon. */
export function consoleAlertPath(a: Pick<ConsoleAlertFacts, 'kind' | 'code'>): string {
  if (a.kind === 'pilot') return '/console?tab=pilot';
  return a.code ? `/console?tab=salons&salon=${encodeURIComponent(a.code)}` : '/console?tab=cards';
}
