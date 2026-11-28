// Emails to a salon owner when the console answers their plan request (owner's brief C4): a payment recorded, free
// time or a pilot offered, or the request declined with the team's message. In the owner's language, with the app's
// own words (../_shared/ownerEmailText.ts, made from the app's translations). No imports at run time, so the app's
// tests can check it too (owner.test.ts).
import type { OWNER_EMAIL_TEXT } from '../_shared/ownerEmailText.ts';

export type OwnerEmailTexts = (typeof OWNER_EMAIL_TEXT)[keyof typeof OWNER_EMAIL_TEXT];

export interface OwnerEmail {
  id: string;
  kind: 'plan_activated' | 'plan_offer' | 'plan_declined';
  data: { until?: string; months?: number; pilot?: boolean; message?: string };
  language: string;
  salon: string;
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

export function ownerEmailMessage(e: OwnerEmail, texts: OwnerEmailTexts, app = 'Saloqo'): { subject: string; text: string } {
  const which = e.kind === 'plan_activated' ? texts.planActivated : e.kind === 'plan_declined' ? texts.planDeclined : e.data.pilot ? texts.planPilot : texts.planFree;
  const vars = { app, salon: e.salon, name: e.owner_name ?? '', path: texts.path, until: e.data.until ? longDate(e.data.until, e.language) : '' };
  const message = e.kind === 'plan_activated' ? null : (e.data.message?.trim() ?? null);
  return {
    subject: fill(which.subject, vars),
    text: [
      e.owner_name ? fill(texts.hello, vars) : texts.helloNoName,
      fill(which.body, vars),
      ...(message ? [message] : []),
      ...('again' in which ? [fill(which.again, vars)] : []),
      texts.reply,
      fill(texts.signOff, vars),
    ].join('\n\n'),
  };
}
