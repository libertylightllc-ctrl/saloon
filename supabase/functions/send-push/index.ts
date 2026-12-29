// Delivers waiting notifications to the phones of the people they are for (Expo push service).
// Called every minute by pg_cron (dispatch_push) and safe to call any time: two runs never send the same alert at once.
// An alert is marked as sent only after it went; a device that did not get it is tried again (migration 235, ./send.ts).
// PUSH_ENDPOINT overrides the Expo URL on the local stack only (the push-sink stand-in; ../_shared/env.ts).
// Each push is in the person's language (Batch 2, item 7): the language they last used the app in at that salon,
// else the one they signed up in, else English, with the app's own words for the alert (./words.ts, a checked copy);
// an alert the app has no words for, or anything that goes wrong in the wording, sends the stored English as before.
// Website notifications (16 Dec 2026): the same words also go to each person's browsers that turned them on, each
// encrypted for that browser and signed with the app's VAPID key (../_shared/webPush.ts); a browser whose push
// service answers 404 or 410 has gone and is forgotten. Without the VAPID_PRIVATE_KEY secret, browsers get nothing and System Health says so.
// Remind Me (Release 7 B-1): the reminders customers asked for on their private booking link go out in the same run,
// next to the team's alerts (./reminders.ts); neither can stop the other. So do the Console's own alerts for the Saloqo team
// (new salon alert, 29 Dec 2026; ./consoleAlerts.ts).
import { createClient } from 'npm:@supabase/supabase-js@2.109.0';

import { cors, json } from '../_shared/staff.ts';
import { LOCAL, localOnly, secret } from '../_shared/env.ts';
import { LOCAL_VAPID_PUBLIC_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '../_shared/vapid.ts';
import { pushAnswer, webPushRequest, type PushTarget, type VapidKeys } from '../_shared/webPush.ts';
import { sendConsoleAlerts, type ConsoleTaken } from './consoleAlerts.ts';
import { consoleAlertWords } from './consoleWords.ts';
import { notificationPath } from './paths.ts';
import { answersLine, reminderPayload, reminderTitle, sendReminders, type Reminder } from './reminders.ts';
import { sendAlerts, WAIT_MS, whyNot, type Delivery, type PhoneMessage } from './send.ts';
import { CURRENCY_DECIMALS, PUSH_WORDS } from './pushWords.ts';
import { formats, money, translator } from './translate.ts';
import { notificationWords } from './words.ts';

const EXPO = 'https://exp.host/--/api/v2/push/send';

interface Pending {
  id: string;
  member_id: string;
  type: string;
  title: string;
  body: string;
  entity_type: string | null;
  entity_id: string | null;
  /** The phones of the person it is for. */
  tokens: string[];
  /** The alert's details, the person's language and the salon's currency and time zone (migration 156). */
  data?: Record<string, unknown> | null;
  language?: string | null;
  currency?: string | null;
  timezone?: string | null;
  /** The person's browsers with notifications on (migration 160); a test goes only to its own browser. */
  web?: PushTarget[] | null;
}

/** The app's VAPID keys: the live secret, or on the local stack its stand-in ("local-…", supabase/config.toml). */
function vapidKeys(): VapidKeys | null {
  const privateKey = LOCAL ? Deno.env.get('VAPID_PRIVATE_KEY')?.replace(/^local-/, '') : secret('VAPID_PRIVATE_KEY');
  if (!privateKey) return null;
  return { publicKey: LOCAL ? LOCAL_VAPID_PUBLIC_KEY : VAPID_PUBLIC_KEY, privateKey, subject: VAPID_SUBJECT };
}

/** Only the browsers' push services over https (the database allows no others); the local stand-in on the local stack. */
const webEndpointOk = (endpoint: string) =>
  endpoint.startsWith('https://') || (LOCAL && endpoint.startsWith('http://kong:8000/functions/v1/push-sink/'));

/** One notification to one browser; never throws. */
async function sendWeb(n: Pending, target: PushTarget, words: { title: string; body: string }, keys: VapidKeys | null): Promise<Delivery> {
  const record = { notification_id: n.id, token: target.endpoint, ticket: null, ...words };
  if (!keys) return { ...record, status: 'error', detail: 'the key for browser alerts is missing' };
  if (!webEndpointOk(target.endpoint)) return { ...record, status: 'error', detail: 'endpoint not allowed' };
  try {
    const url = n.type === 'push_test' ? '/notification-settings' : notificationPath({ entity_type: n.entity_type, entity_id: n.entity_id, data: n.data ?? {} });
    const payload = JSON.stringify({ ...words, url, id: n.id, type: n.type });
    // A test is only worth showing for a few minutes; an alert for up to 12 hours (a phone switched off overnight).
    const request = await webPushRequest(target, payload, keys, n.type === 'push_test' ? 300 : 12 * 3600);
    const res = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(WAIT_MS) });
    const answer = await pushAnswer(target.endpoint, res);
    return { ...record, status: answer.ok ? 'ok' : 'error', detail: answer.detail, gone: answer.status === 404 || answer.status === 410 };
  } catch (e) {
    return { ...record, status: 'error', detail: whyNot(e) };
  }
}

/** Up to 100 messages to phones, through Expo; never throws. */
async function sendPhones(batch: PhoneMessage<Pending>[], endpoint: string): Promise<Delivery[]> {
  const line = (m: PhoneMessage<Pending>, status: string, ticket: string | null, detail: string | null): Delivery => ({
    notification_id: m.alert.id, token: m.token, status, ticket, detail, title: m.words.title, body: m.words.body, gone: detail === 'DeviceNotRegistered',
  });
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      // collapseId and tag: the alert's own ID, so a second try replaces the first on the phone.
      body: JSON.stringify(batch.map(({ alert: n, token, words }) => ({
        to: token, ...words, sound: 'default', collapseId: n.id, tag: n.id,
        data: { id: n.id, type: n.type, entity_type: n.entity_type, entity_id: n.entity_id },
      }))),
      signal: AbortSignal.timeout(WAIT_MS),
    });
    if (!res.ok) {
      await res.body?.cancel();
      return batch.map((m) => line(m, 'error', null, `HTTP ${res.status}`));
    }
    const tickets = ((await res.json()) as { data?: { status: string; id?: string; message?: string; details?: { error?: string } }[] }).data ?? [];
    return batch.map((m, i) => {
      const t = tickets[i] ?? { status: 'error', message: 'no ticket' };
      return line(m, t.status, t.id ?? null, t.details?.error ?? t.message ?? null);
    });
  } catch (e) {
    return batch.map((m) => line(m, 'error', null, whyNot(e)));
  }
}

/** The title and body in the person's language; the stored English when the words cannot be made. */
function wordsFor(n: Pending): { title: string; body: string } {
  try {
    if (!n.data) return { title: n.title, body: n.body };
    const language = n.language ?? 'en';
    const words = notificationWords(
      { type: n.type, title: n.title, body: n.body, data: n.data },
      translator(language, PUSH_WORDS),
      formats(language, n.timezone ?? 'UTC'),
      money(n.currency ?? 'AED', CURRENCY_DECIMALS),
    );
    return words.title ? words : { title: n.title, body: n.body };
  } catch {
    return { title: n.title, body: n.body };
  }
}

/** The reminders customers asked for; the number sent. Never throws, so the team's alerts always go out. */
async function remind(admin: ReturnType<typeof createClient>, keys: VapidKeys | null): Promise<number> {
  try {
    if (!keys) return 0;
    const { data, error } = await admin.rpc('take_booking_reminders', { p_limit: 100 });
    if (error) throw error;
    return await sendReminders((data ?? []) as Reminder[], {
      send: async (r) => {
        if (!webEndpointOk(r.web.endpoint)) throw new Error('endpoint not allowed');
        const t = translator(r.language, PUSH_WORDS);
        const words = { title: reminderTitle(r, t('remind.push.title')), body: t('remind.push.body', { at: formats(r.language, r.timezone).at(r.start_at) }) };
        const request = await webPushRequest(r.web, reminderPayload(r, words), keys, r.ttl);
        const res = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(WAIT_MS) });
        return await pushAnswer(r.web.endpoint, res);
      },
      record: async (results) => {
        const saved = await admin.rpc('record_booking_reminders', { p_results: results });
        if (saved.error) throw new Error(saved.error.message);
      },
      // Every answer is written down, also when it was accepted: one line for those, one for the refused.
      answers: async (results) => {
        for (const ok of [true, false]) {
          const some = results.filter((r) => r.ok === ok);
          if (some.length) await admin.rpc('log_health', { p_kind: 'push', p_ok: ok, p_detail: answersLine(some) });
        }
      },
    });
  } catch (e) {
    console.error('reminders:', whyNot(e));
    return 0;
  }
}

/** The Console's alerts to the Saloqo team's phones; the number sent. Never throws, so the salons' alerts always go out. */
async function consoleAlerts(admin: ReturnType<typeof createClient>, keys: VapidKeys | null): Promise<number> {
  try {
    if (!keys) return 0;
    const { data, error } = await admin.rpc('take_console_alerts');
    if (error) throw error;
    return await sendConsoleAlerts(data as ConsoleTaken, {
      words: (a, language) => {
        const t = translator(language, PUSH_WORDS);
        if (!a) return { title: t('console.alerts.first.title'), body: t('console.alerts.first.body') };
        const names = new Intl.DisplayNames([language], { type: 'region' });
        return consoleAlertWords(a, t, { at: formats(language, 'Asia/Dubai').at, country: (code) => names.of(code) ?? code });
      },
      send: async (phone, payload) => {
        if (!webEndpointOk(phone.endpoint)) throw new Error('endpoint not allowed');
        const request = await webPushRequest(phone, payload, keys, 12 * 3600);
        const res = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(WAIT_MS) });
        return await pushAnswer(phone.endpoint, res);
      },
      record: async (results) => {
        const saved = await admin.rpc('record_console_alerts', { p_results: results });
        if (saved.error) throw new Error(saved.error.message);
      },
    });
  } catch (e) {
    console.error('console alerts:', whyNot(e));
    return 0;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const keys = vapidKeys();
  const reminding = remind(admin, keys);
  const telling = consoleAlerts(admin, keys);
  const answer = await alertsRun(admin, keys);
  const reminders = await reminding;
  const consoleSent = await telling;
  return json({ ...answer.body, ...(reminders ? { reminders } : {}), ...(consoleSent ? { console: consoleSent } : {}) }, answer.status);
});

async function alertsRun(admin: ReturnType<typeof createClient>, keys: VapidKeys | null): Promise<{ body: Record<string, unknown>; status: number }> {
  // Take a batch in one step inside the database, with each person's devices that did not get it yet. It is kept for
  // this run, so an overlapping run cannot send the same one; it is marked as sent only at the end (finish_alerts).
  const { data: taken, error } = await admin.rpc('take_alerts', { p_limit: 300 });
  if (error) return { body: { error: error.message }, status: 500 };
  const alerts = (taken ?? []) as Pending[];
  if (alerts.length === 0) return { body: { sent: 0 }, status: 200 };

  const endpoint = localOnly('PUSH_ENDPOINT') || EXPO;
  const run = await sendAlerts(alerts, {
    words: wordsFor,
    phones: (batch) => sendPhones(batch, endpoint),
    browser: (n, target, words) => sendWeb(n, target, words, keys),
    record: async (results) => {
      const saved = await admin.rpc('record_alert_sends', { p_results: results });
      if (saved.error) throw new Error(saved.error.message);
    },
  });
  const { data: end, error: endError } = await admin.rpc('finish_alerts', { p_tried: run.tried, p_not_started: run.notStarted });
  if (endError) return { body: { error: endError.message }, status: 500 };
  return { body: { notifications: alerts.length, messages: run.messages, delivered: run.delivered, ...(end as object), left: run.notStarted.length }, status: 200 };
}
