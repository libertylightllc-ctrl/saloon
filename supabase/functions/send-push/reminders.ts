// Remind Me (Release 7 B-1): the reminders customers asked for on their private booking link. The salon's name, the
// day and the time; no customer's name and no service (owner, 29 Dec 2026). Tested on its own (reminders.test.ts): it has no network of its own.
import type { PushTarget } from '../_shared/webPush.ts';
import { STOP_AFTER_MS, whyNot, type Words } from './send.ts';

export interface Reminder {
  id: string;
  kind: 'day' | 'hours';
  start_at: string;
  /** Missing until the database file that adds it is live. */
  salon?: string | null;
  timezone: string;
  /** The private booking link's own part: tapping the notification opens it. */
  token: string;
  language: string;
  web: PushTarget;
  /** How many seconds the push service may keep it for a phone that is off (never into the night). */
  ttl: number;
}
export interface ReminderResult {
  id: string;
  kind: string;
  start_at: string;
  ok: boolean;
  gone: boolean;
  /** What the push service answered, or why there was no answer; never an address. */
  detail: string | null;
}

const AT_ONCE = 10;

/** The title: the salon's name, so the customer knows at once whose reminder it is. */
export const reminderTitle = (r: Reminder, otherwise: string): string => r.salon?.trim().slice(0, 80) || otherwise;

/** What the browser gets. The same id for a second try, so it replaces the first. */
export const reminderPayload = (r: Reminder, words: Words) =>
  JSON.stringify({ ...words, url: `/booking/${r.token}`, id: `${r.id}-${r.kind}`, type: 'booking_reminder' });

export async function sendReminders(
  reminders: Reminder[],
  how: {
    /** One request to the browser's push service, and its answer (webPush.ts, pushAnswer). */
    send: (r: Reminder) => Promise<{ ok: boolean; status: number; detail: string }>;
    record: (results: ReminderResult[]) => Promise<void>;
    /** At the end: every answer of this run, for System Health. */
    answers?: (results: ReminderResult[]) => Promise<void>;
    now?: () => number;
  },
): Promise<number> {
  const now = how.now ?? Date.now;
  const stopAt = now() + STOP_AFTER_MS;
  let next = 0;
  let sent = 0;
  const all: ReminderResult[] = [];
  const one = async () => {
    while (next < reminders.length && now() < stopAt) {
      const r = reminders[next++]!;
      const result: ReminderResult = { id: r.id, kind: r.kind, start_at: r.start_at, ok: false, gone: false, detail: null };
      try {
        const answer = await how.send(r);
        result.ok = answer.ok;
        result.gone = answer.status === 404 || answer.status === 410;
        result.detail = answer.detail;
      } catch (e) {
        result.detail = whyNot(e);
      }
      if (result.ok) sent += 1;
      all.push(result);
      await how.record([result]).catch(() => how.record([result])).catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, reminders.length) }, one));
  if (all.length) await how.answers?.(all).catch(() => undefined);
  return sent;
}

/** The answers of one run as one line for System Health: as many as fit, then how many more. */
export function answersLine(results: ReminderResult[]): string {
  let line = `Booking reminder: ${results[0]?.detail ?? 'no answer'}`;
  for (let i = 1; i < results.length; i++) {
    const next = `; ${results[i]!.detail ?? 'no answer'}`;
    if (line.length + next.length > 480) return `${line}; and ${results.length - i} more`;
    line += next;
  }
  return line;
}
