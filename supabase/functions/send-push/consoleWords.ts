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
      a.salon ?? t('console.alerts.noSalon'),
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
