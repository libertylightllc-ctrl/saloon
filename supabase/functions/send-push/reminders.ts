// Remind Me (Release 7 B-1): the reminders customers asked for on their private booking link. No name, salon or service
// in the notification: only the day and time. Tested on its own (reminders.test.ts): it has no network of its own.
import type { PushTarget } from '../_shared/webPush.ts';
import { STOP_AFTER_MS, whyNot, type Words } from './send.ts';

export interface Reminder {
  id: string;
  kind: 'day' | 'hours';
  start_at: string;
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
  detail: string | null;
}

const AT_ONCE = 10;

/** What the browser gets. The same id for a second try, so it replaces the first. */
export const reminderPayload = (r: Reminder, words: Words) =>
  JSON.stringify({ ...words, url: `/booking/${r.token}`, id: `${r.id}-${r.kind}`, type: 'booking_reminder' });

export async function sendReminders(
  reminders: Reminder[],
  how: {
    /** One request to the browser's push service; the answer's status. */
    send: (r: Reminder) => Promise<{ ok: boolean; status: number }>;
    record: (results: ReminderResult[]) => Promise<void>;
    now?: () => number;
  },
): Promise<number> {
  const now = how.now ?? Date.now;
  const stopAt = now() + STOP_AFTER_MS;
  let next = 0;
  let sent = 0;
  const one = async () => {
    while (next < reminders.length && now() < stopAt) {
      const r = reminders[next++]!;
      const result: ReminderResult = { id: r.id, kind: r.kind, start_at: r.start_at, ok: false, gone: false, detail: null };
      try {
        const answer = await how.send(r);
        result.ok = answer.ok;
        result.gone = answer.status === 404 || answer.status === 410;
        if (!answer.ok) result.detail = `HTTP ${answer.status}`;
      } catch (e) {
        result.detail = whyNot(e);
      }
      if (result.ok) sent += 1;
      await how.record([result]).catch(() => how.record([result])).catch(() => undefined);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, reminders.length) }, one));
  return sent;
}
