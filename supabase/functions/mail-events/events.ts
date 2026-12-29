// What Resend tells about an email after it took it (owner, 29 Dec 2026): checked and read here, without imports, so the app's tests
// can check it (events.test.ts). Resend signs its calls the Svix way: HMAC-SHA256 of "id.time.body" with the secret after "whsec_".

/** Five minutes either way: an old call written down by somebody cannot be sent again later. */
const TOLERANCE = 5 * 60;

const bytes = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function sign(secret: string, id: string, time: string, raw: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', bytes(secret.replace(/^(whsec_|local-)/, '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${time}.${raw}`));
  return btoa(String.fromCharCode(...new Uint8Array(mac)));
}

/** The header can hold several signatures ("v1,abc v1,def"), as while a secret is being changed. */
export async function signedByResend(secret: string, h: { id: string | null; time: string | null; signature: string | null }, raw: string, nowSeconds: number): Promise<boolean> {
  if (!h.id || !h.time || !h.signature || !/^\d+$/.test(h.time) || Math.abs(nowSeconds - Number(h.time)) > TOLERANCE) return false;
  const good = await sign(secret, h.id, h.time, raw).catch(() => null);
  if (!good) return false;
  return h.signature.split(' ').some((s) => s.startsWith('v1,') && same(s.slice(3), good));
}

export interface MailEvent {
  id: string;
  state: 'delivered' | 'delayed' | 'bounced' | 'spam' | 'failed';
  at: string | null;
  reason: string | null;
}

const STATES: Record<string, MailEvent['state']> = {
  'email.delivered': 'delivered',
  'email.delivery_delayed': 'delayed',
  'email.bounced': 'bounced',
  'email.suppressed': 'bounced',
  'email.complained': 'spam',
  'email.failed': 'failed',
};
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Only emails to salon owners carry our number (the "owner_email" tag); sign-in codes and team alerts give null. */
export function readEvent(body: unknown): MailEvent | null {
  const e = body as { type?: unknown; created_at?: unknown; data?: { tags?: unknown; bounce?: { message?: unknown }; suppressed?: { message?: unknown }; failed?: { reason?: unknown } } } | null;
  const state = typeof e?.type === 'string' && Object.hasOwn(STATES, e.type) ? STATES[e.type]! : null;
  const id = (e?.data?.tags as { owner_email?: unknown } | undefined)?.owner_email;
  if (!state || typeof id !== 'string' || !ID.test(id)) return null;
  const why = e?.data?.bounce?.message ?? e?.data?.suppressed?.message ?? e?.data?.failed?.reason;
  const at = typeof e?.created_at === 'string' && !Number.isNaN(Date.parse(e.created_at)) ? e.created_at : null;
  // The other server's words can hold the address: it is not kept a second time.
  const reason = typeof why === 'string' ? why.replace(/[^\s<>"'(]+@[^\s<>"'),;]+/g, '…').slice(0, 200) : null;
  return { id, state, at, reason };
}
