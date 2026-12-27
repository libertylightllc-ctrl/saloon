// One run of the alert sender, without any network of its own (so it is tested on its own: send.test.ts). It sends to
// phones and browsers at the same time, writes down each result soon after it happened, and stops starting new ones in
// time for the database, which waits 20 seconds for the answer.
import type { PushTarget } from '../_shared/webPush.ts';

/** How long one push service may take to answer. */
export const WAIT_MS = 6_000;
/** After this long, nothing new is started; the rest goes in the next run. */
export const STOP_AFTER_MS = 8_000;
/** Browsers sent to at the same time. */
const AT_ONCE = 10;
/** Expo takes at most 100 messages in one request. */
const PHONES_A_REQUEST = 100;

export interface Words {
  title: string;
  body: string;
}
export interface Alert {
  id: string;
  tokens: string[];
  web?: PushTarget[] | null;
}
export interface PhoneMessage<A extends Alert> {
  alert: A;
  token: string;
  words: Words;
}
export interface Delivery extends Words {
  notification_id: string;
  token: string;
  status: string;
  ticket: string | null;
  detail: string | null;
  /** The phone or browser is no longer there: forget it. */
  gone?: boolean;
}

/** Why a request failed, in short, without the address (a browser's address is private). */
export function whyNot(e: unknown): string {
  if (e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError')) return `no answer in ${WAIT_MS / 1000} seconds`;
  return String(e).replace(/https?:\/\/[^\s)]+/g, 'address').slice(0, 300);
}

export async function sendAlerts<A extends Alert>(
  alerts: A[],
  how: {
    words: (alert: A) => Words;
    phones: (batch: PhoneMessage<A>[]) => Promise<Delivery[]>;
    browser: (alert: A, target: PushTarget, words: Words) => Promise<Delivery>;
    record: (results: Delivery[]) => Promise<void>;
    now?: () => number;
  },
): Promise<{ tried: string[]; notStarted: string[]; messages: number; delivered: number }> {
  const now = how.now ?? Date.now;
  const stopAt = now() + STOP_AFTER_MS;
  const tried = new Set<string>();
  let messages = 0;
  let delivered = 0;

  /** A result that cannot be written down is tried once more; then the alert counts as not delivered. */
  const save = async (results: Delivery[]) => {
    messages += results.length;
    delivered += results.filter((r) => r.status === 'ok').length;
    await how.record(results).catch(() => how.record(results)).catch(() => undefined);
  };

  const phones = alerts.flatMap((alert) => alert.tokens.map((token) => ({ alert, token, words: how.words(alert) })));
  const toPhones = async () => {
    for (let i = 0; i < phones.length && now() < stopAt; i += PHONES_A_REQUEST) {
      const batch = phones.slice(i, i + PHONES_A_REQUEST);
      batch.forEach((m) => tried.add(m.alert.id));
      await save(await how.phones(batch));
    }
  };

  const browsers = alerts.flatMap((alert) => (alert.web ?? []).map((target) => ({ alert, target, words: how.words(alert) })));
  let next = 0;
  const toBrowsers = async () => {
    while (next < browsers.length && now() < stopAt) {
      const { alert, target, words } = browsers[next++]!;
      tried.add(alert.id);
      await save([await how.browser(alert, target, words)]);
    }
  };

  await Promise.all([toPhones(), ...Array.from({ length: Math.min(AT_ONCE, browsers.length) }, toBrowsers)]);
  return { tried: [...tried], notStarted: alerts.filter((a) => !tried.has(a.id)).map((a) => a.id), messages, delivered };
}
