/**
 * Website notifications (Web Push; the owner's brief of 16 Dec 2026), with the browsers' own free push services and no
 * outside library: the message is encrypted for the one browser it is for (RFC 8291, "aes128gcm") and signed with the
 * salon app's VAPID key (RFC 8292), using only the Web Crypto API, so the same code runs in send-push (Deno), in the
 * local push stand-in, and in the app's tests (Node). The private key lives only in a Supabase secret.
 *
 * Keys are base64url without padding, as browsers give them: a public key is the 65-byte uncompressed point
 * (0x04 || x || y), a private key the 32-byte scalar d.
 */

/** A browser's subscription: where to send, and its keys for the encryption. */
export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** The salon app's VAPID key pair and its contact (a mailto: or https: address, as Apple asks). */
export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const enc = new TextEncoder();
const subtle = () => globalThis.crypto.subtle;

export function b64u(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64u(text: string): Uint8Array<ArrayBuffer> {
  const plain = text.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
  const bin = atob(plain + '='.repeat((4 - (plain.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function concat(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

async function hmac(key: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const k = await subtle().importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await subtle().sign('HMAC', k, data));
}

/** A P-256 key as a JWK, from its base64url public point and (optionally) private scalar. */
function jwk(publicKey: string, privateKey?: string): JsonWebKey {
  const point = unb64u(publicKey);
  if (point.length !== 65 || point[0] !== 4) throw new Error('bad_public_key');
  return {
    kty: 'EC',
    crv: 'P-256',
    x: b64u(point.slice(1, 33)),
    y: b64u(point.slice(33, 65)),
    ...(privateKey ? { d: privateKey } : {}),
    ext: true,
  };
}

/** The content key and nonce both sides derive (RFC 8291 §3.3–3.4, RFC 8188 §2.2–2.3). */
async function contentKeys(ecdh: Uint8Array<ArrayBuffer>, auth: Uint8Array<ArrayBuffer>, uaPublic: Uint8Array, asPublic: Uint8Array, salt: Uint8Array<ArrayBuffer>) {
  const prkKey = await hmac(auth, ecdh);
  const ikm = await hmac(prkKey, concat(enc.encode('WebPush: info\0'), uaPublic, asPublic, Uint8Array.of(1)));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, concat(enc.encode('Content-Encoding: aes128gcm\0'), Uint8Array.of(1)))).slice(0, 16);
  const nonce = (await hmac(prk, concat(enc.encode('Content-Encoding: nonce\0'), Uint8Array.of(1)))).slice(0, 12);
  return { cek, nonce };
}

/**
 * The encrypted body for one browser: header (salt, record size 4096, the sender's one-time public key) and one record.
 * `salt` and `sender` are fixed only by the tests (RFC 8291 Appendix A); otherwise both are new for every message.
 */
export async function encryptPayload(
  plaintext: Uint8Array,
  target: Pick<PushTarget, 'p256dh' | 'auth'>,
  fixed?: { salt: Uint8Array<ArrayBuffer>; sender: { publicKey: string; privateKey: string } },
): Promise<Uint8Array<ArrayBuffer>> {
  const uaPublic = unb64u(target.p256dh);
  const auth = unb64u(target.auth);
  if (uaPublic.length !== 65 || auth.length !== 16) throw new Error('bad_subscription_keys');
  if (plaintext.length > 3993) throw new Error('payload_too_large');
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' } as const;
  let senderPrivate: CryptoKey;
  let asPublic: Uint8Array<ArrayBuffer>;
  if (fixed) {
    senderPrivate = await subtle().importKey('jwk', jwk(fixed.sender.publicKey, fixed.sender.privateKey), algorithm, false, ['deriveBits']);
    asPublic = unb64u(fixed.sender.publicKey);
  } else {
    const pair = (await subtle().generateKey(algorithm, true, ['deriveBits'])) as CryptoKeyPair;
    senderPrivate = pair.privateKey;
    asPublic = new Uint8Array(await subtle().exportKey('raw', pair.publicKey));
  }
  const receiver = await subtle().importKey('raw', uaPublic, algorithm, false, []);
  const ecdh = new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: receiver }, senderPrivate, 256));
  const salt = fixed?.salt ?? globalThis.crypto.getRandomValues(new Uint8Array(16));
  const { cek, nonce } = await contentKeys(ecdh, auth, uaPublic, asPublic, salt);
  const key = await subtle().importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // One record, ending with the last-record delimiter (0x02) and no further padding.
  const record = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, key, concat(plaintext, Uint8Array.of(2))));
  const header = concat(salt, Uint8Array.of(0, 0, 0x10, 0), Uint8Array.of(asPublic.length), asPublic);
  return concat(header, record);
}

/** The browser's side: reads an encrypted body with its own keys (the local push stand-in and the tests). */
export async function decryptPayload(body: Uint8Array, receiver: { publicKey: string; privateKey: string; auth: string }): Promise<Uint8Array> {
  const salt = body.slice(0, 16);
  const idLength = body[20] ?? 0;
  const asPublic = body.slice(21, 21 + idLength);
  const record = body.slice(21 + idLength);
  const algorithm = { name: 'ECDH', namedCurve: 'P-256' } as const;
  const own = await subtle().importKey('jwk', jwk(receiver.publicKey, receiver.privateKey), algorithm, false, ['deriveBits']);
  const sender = await subtle().importKey('raw', asPublic, algorithm, false, []);
  const ecdh = new Uint8Array(await subtle().deriveBits({ name: 'ECDH', public: sender }, own, 256));
  const { cek, nonce } = await contentKeys(ecdh, unb64u(receiver.auth), unb64u(receiver.publicKey), asPublic, salt);
  const key = await subtle().importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const padded = new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: nonce, tagLength: 128 }, key, record));
  const end = padded.lastIndexOf(2);
  if (end < 0) throw new Error('bad_padding');
  return padded.slice(0, end);
}

/** The Authorization header that proves the message comes from the salon app (VAPID, RFC 8292): a 12-hour ES256 token. */
export async function vapidAuthorization(endpoint: string, keys: VapidKeys, now = Date.now()): Promise<string> {
  const head = b64u(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: keys.subject })));
  const signing = await subtle().importKey('jwk', jwk(keys.publicKey, keys.privateKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const signature = new Uint8Array(await subtle().sign({ name: 'ECDSA', hash: 'SHA-256' }, signing, enc.encode(`${head}.${claims}`)));
  return `vapid t=${head}.${claims}.${b64u(signature)}, k=${keys.publicKey}`;
}

/** Checks a VAPID header as a push service does: signed by its key, for this push service, not expired. */
export async function checkVapid(authorization: string, audience: string, now = Date.now()): Promise<boolean> {
  const match = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(authorization.trim());
  if (!match) return false;
  const [, head, claims, signature, publicKey] = match as unknown as [string, string, string, string, string];
  const key = await subtle().importKey('jwk', jwk(publicKey), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  const ok = await subtle().verify({ name: 'ECDSA', hash: 'SHA-256' }, key, unb64u(signature), enc.encode(`${head}.${claims}`));
  if (!ok) return false;
  const body = JSON.parse(new TextDecoder().decode(unb64u(claims))) as { aud?: string; exp?: number; sub?: string };
  return body.aud === audience && typeof body.exp === 'number' && body.exp * 1000 > now && /^(mailto:|https:)/.test(body.sub ?? '');
}

/**
 * The request that delivers one message to one browser (`ttl` in seconds: how long the push service may hold it).
 * No "Topic" header (28 Dec 2026): it is optional and Apple may refuse a message that has one (400 BadWebPushTopic). A
 * second try still replaces the first on the device, by the id in the message (public/sw.js).
 */
export async function webPushRequest(target: PushTarget, payload: string, keys: VapidKeys, ttl = 12 * 3600): Promise<{ url: string; init: RequestInit }> {
  const body = await encryptPayload(enc.encode(payload), target);
  return {
    url: target.endpoint,
    init: {
      method: 'POST',
      headers: {
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        TTL: String(ttl),
        Urgency: 'high',
        Authorization: await vapidAuthorization(target.endpoint, keys),
      },
      body,
    },
  };
}

const SERVICES: [string, string][] = [['push.apple.com', 'Apple'], ['googleapis.com', 'Google'], ['mozilla.com', 'Mozilla'], ['notify.windows.com', 'Microsoft']];

/** A reason in the service's own words, without anything that could be an address or a key. */
const plain = (text: string) =>
  text.replace(/<[^>]*>/g, ' ').replace(/https?:\S+/g, 'address').replace(/[\w+/=.:-]{32,}/g, '…').replace(/\s+/g, ' ').trim().slice(0, 120);

/**
 * What the push service answered, exactly, to be written down: whose it is, the code, the reason when it refused, and
 * Apple's own number for the message (its apns-id). Never the browser's address, and never the message's own address,
 * which some services send back.
 */
export async function pushAnswer(endpoint: string, res: Response): Promise<{ ok: boolean; status: number; detail: string }> {
  const host = new URL(endpoint).hostname;
  const service = SERVICES.find(([end]) => host === end || host.endsWith(`.${end}`))?.[1] ?? 'push service';
  let reason = '';
  if (res.ok) await res.body?.cancel().catch(() => undefined);
  else {
    const text = await res.text().catch(() => '');
    try {
      reason = plain(String((JSON.parse(text) as { reason?: unknown }).reason ?? text));
    } catch {
      reason = plain(text);
    }
  }
  const id = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.exec(res.headers.get('apns-id') ?? '')?.[0];
  return { ok: res.ok, status: res.status, detail: `${service} HTTP ${res.status}${reason ? ` ${reason}` : ''}${id ? `, id ${id}` : ''}` };
}
