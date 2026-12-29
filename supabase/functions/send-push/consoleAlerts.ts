// New salon alert (29 Dec 2026): the Console's alerts to the phones signed up there (migration 244). Those phones belong to the
// Console login, not to a salon. Tested on its own (consoleAlerts.test.ts): it has no network of its own.
import type { PushTarget } from '../_shared/webPush.ts';
import { consoleAlertPath, type ConsoleAlertFacts } from './consoleWords.ts';
import { STOP_AFTER_MS, whyNot, type Words } from './send.ts';

export interface ConsolePhone extends PushTarget {
  id: string;
  language: string;
}
export interface ConsoleTaken {
  alerts: (ConsoleAlertFacts & { phones: ConsolePhone[] | null })[];
  /** Phones that wait for their first alert, or for Send Me A Test. */
  tests: ConsolePhone[];
}
export interface ConsoleResult {
  alert: string | null;
  phone: string;
  ok: boolean;
  gone: boolean;
  /** What the push service answered, or why there was no answer; never an address. */
  detail: string | null;
}

const AT_ONCE = 10;

export async function sendConsoleAlerts(
  taken: ConsoleTaken,
  how: {
    /** The alert's words; null for a test. */
    words: (alert: ConsoleAlertFacts | null, language: string) => Words;
    send: (phone: ConsolePhone, payload: string) => Promise<{ ok: boolean; status: number; detail: string }>;
    record: (results: ConsoleResult[]) => Promise<void>;
    now?: () => number;
  },
): Promise<number> {
  const now = how.now ?? Date.now;
  const stopAt = now() + STOP_AFTER_MS;
  const jobs = [
    ...taken.alerts.flatMap((a) => (a.phones ?? []).map((phone) => ({ alert: a as ConsoleAlertFacts | null, phone }))),
    ...taken.tests.map((phone) => ({ alert: null, phone })),
  ];
  const results: ConsoleResult[] = [];
  let next = 0;
  const one = async () => {
    while (next < jobs.length && now() < stopAt) {
      const { alert, phone } = jobs[next++]!;
      const result: ConsoleResult = { alert: alert?.id ?? null, phone: phone.id, ok: false, gone: false, detail: null };
      try {
        // The alert's own id: a second try replaces the first on the phone.
        const answer = await how.send(
          phone,
          JSON.stringify({
            ...how.words(alert, phone.language),
            url: alert ? consoleAlertPath(alert) : '/console?tab=alerts',
            id: alert?.id ?? 'console-test',
            type: 'console_alert',
          }),
        );
        result.ok = answer.ok;
        result.gone = answer.status === 404 || answer.status === 410;
        result.detail = answer.detail;
      } catch (e) {
        result.detail = whyNot(e);
      }
      results.push(result);
    }
  };
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, jobs.length) }, one));
  if (results.length) await how.record(results);
  return results.filter((r) => r.ok).length;
}
