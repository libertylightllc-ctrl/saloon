// Delivers waiting notifications to the phones of the people they are for (Expo push service).
// Called every minute by pg_cron (dispatch_push) and safe to call any time: each notification goes out once.
// PUSH_ENDPOINT overrides the Expo URL on the local stack only (the push-sink stand-in; ../_shared/env.ts).
// Each push is in the person's language (Batch 2, item 7): the language they last used the app in at that salon,
// else the one they signed up in, else English, with the app's own words for the alert (./words.ts, a checked copy);
// an alert the app has no words for, or anything that goes wrong in the wording, sends the stored English as before.
// Website notifications (16 Dec 2026): the same words also go to each person's browsers that turned them on, each
// encrypted for that browser and signed with the app's VAPID key (../_shared/webPush.ts); a browser whose push
// service answers 404 or 410 has gone and is forgotten. Without the VAPID_PRIVATE_KEY secret, browsers are skipped.
import { createClient } from 'npm:@supabase/supabase-js@2.109.0';

import { cors, json } from '../_shared/staff.ts';
import { LOCAL, localOnly, secret } from '../_shared/env.ts';
import { LOCAL_VAPID_PUBLIC_KEY, VAPID_PUBLIC_KEY, VAPID_SUBJECT } from '../_shared/vapid.ts';
import { webPushRequest, type PushTarget, type VapidKeys } from '../_shared/webPush.ts';
import { notificationPath } from './paths.ts';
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

interface Delivery {
  notification_id: string;
  token: string;
  status: string;
  ticket: string | null;
  detail: string | null;
  title: string;
  body: string;
}

/** One notification to one browser; never throws. */
async function sendWeb(n: Pending, target: PushTarget, words: { title: string; body: string }, keys: VapidKeys): Promise<Delivery & { gone: boolean }> {
  const record = { notification_id: n.id, token: target.endpoint, ticket: null, ...words };
  if (!webEndpointOk(target.endpoint)) return { ...record, status: 'error', detail: 'endpoint not allowed', gone: false };
  try {
    const url = n.type === 'push_test' ? '/notification-settings' : notificationPath({ entity_type: n.entity_type, entity_id: n.entity_id, data: n.data ?? {} });
    const payload = JSON.stringify({ ...words, url, id: n.id, type: n.type });
    // A test is only worth showing for a few minutes; an alert for up to 12 hours (a phone switched off overnight).
    const request = await webPushRequest(target, payload, keys, n.type === 'push_test' ? 300 : 12 * 3600);
    const res = await fetch(request.url, { ...request.init, signal: AbortSignal.timeout(10_000) });
    await res.body?.cancel();
    if (res.ok) return { ...record, status: 'ok', detail: null, gone: false };
    return { ...record, status: 'error', detail: `HTTP ${res.status}`, gone: res.status === 404 || res.status === 410 };
  } catch (e) {
    return { ...record, status: 'error', detail: String(e).slice(0, 300), gone: false };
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Take a batch in one step inside the database (marked pushed, with each person's phones): an overlapping run
  // cannot send the same one twice, and no list of ids goes in a URL (past ~200 ids the gateway refused it, 2026-10-20).
  const { data: claimed, error } = await admin.rpc('claim_pending_push', { p_limit: 300 });
  if (error) return json({ error: error.message }, 500);
  const toSend = (claimed ?? []) as Pending[];
  if (toSend.length === 0) return json({ sent: 0 });

  const messages = toSend.flatMap((n) => {
    const words = wordsFor(n);
    return n.tokens.map((to) => ({
      n,
      message: { to, ...words, sound: 'default', data: { id: n.id, type: n.type, entity_type: n.entity_type, entity_id: n.entity_id } },
    }));
  });
  const endpoint = localOnly('PUSH_ENDPOINT') || EXPO;
  let delivered = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    let tickets: { status: string; id?: string; message?: string; details?: { error?: string } }[] = [];
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(chunk.map((c) => c.message)),
      });
      tickets = ((await res.json()) as { data?: typeof tickets }).data ?? [];
    } catch (e) {
      tickets = chunk.map(() => ({ status: 'error', message: String(e) }));
    }
    const records = chunk.map((c, j) => {
      const t = tickets[j] ?? { status: 'error', message: 'no ticket' };
      if (t.status === 'ok') delivered += 1;
      return {
        notification_id: c.n.id,
        token: c.message.to,
        status: t.status,
        ticket: t.id ?? null,
        detail: t.details?.error ?? t.message ?? null,
        title: c.message.title,
        body: c.message.body,
      };
    });
    await admin.from('push_deliveries').insert(records);
    // A phone that uninstalled the app: forget its token.
    const gone = records.filter((r) => r.detail === 'DeviceNotRegistered').map((r) => r.token);
    if (gone.length) await admin.from('push_tokens').delete().in('token', gone);
  }

  // Website notifications: the same words to each browser, ten at a time.
  const keys = vapidKeys();
  const web = keys ? toSend.flatMap((n) => (n.web ?? []).map((target) => ({ n, target, words: wordsFor(n) }))) : [];
  for (let i = 0; i < web.length; i += 10) {
    const results = await Promise.all(web.slice(i, i + 10).map((w) => sendWeb(w.n, w.target, w.words, keys!)));
    delivered += results.filter((r) => r.status === 'ok').length;
    await admin.from('push_deliveries').insert(results.map(({ gone: _gone, ...r }) => r));
    // A browser that unsubscribed or was reset: forget it. Delivered ones were seen now.
    const gone = results.filter((r) => r.gone).map((r) => r.token);
    if (gone.length) await admin.from('web_push_subscriptions').delete().in('endpoint', gone);
    const seen = results.filter((r) => r.status === 'ok').map((r) => r.token);
    if (seen.length) await admin.from('web_push_subscriptions').update({ last_used_at: new Date().toISOString() }).in('endpoint', seen);
  }
  return json({ notifications: toSend.length, messages: messages.length + web.length, delivered });
});
