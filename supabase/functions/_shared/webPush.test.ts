/**
 * Website notifications' encryption and signature (the owner's Web Push brief, 16 Dec 2026), checked against the
 * worked example of the standard itself (RFC 8291 §5 and Appendix A), then round trips with fresh keys.
 */
import { webcrypto } from 'node:crypto';

import { b64u, checkVapid, decryptPayload, encryptPayload, pushAnswer, unb64u, vapidAuthorization, webPushRequest } from './webPush';

if (!globalThis.crypto?.subtle) Object.defineProperty(globalThis, 'crypto', { value: webcrypto });

// RFC 8291 §5: "When I grow up, I want to be a watermelon".
const RFC = {
  plaintext: 'V2hlbiBJIGdyb3cgdXAsIEkgd2FudCB0byBiZSBhIHdhdGVybWVsb24',
  asPublic: 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8',
  asPrivate: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw',
  uaPublic: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  uaPrivate: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
  salt: 'DGv6ra1nlYgDCS1FRnbzlw',
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  body:
    'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27ml' +
    'mlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPT' +
    'pK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN',
};

/** A browser's fresh subscription keys, as base64url. */
async function browserKeys() {
  const pair = (await globalThis.crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const jwk = await globalThis.crypto.subtle.exportKey('jwk', pair.privateKey);
  return {
    publicKey: b64u(new Uint8Array(await globalThis.crypto.subtle.exportKey('raw', pair.publicKey))),
    privateKey: jwk.d!,
    auth: b64u(globalThis.crypto.getRandomValues(new Uint8Array(16))),
  };
}

async function vapidPair() {
  const pair = (await globalThis.crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign'])) as CryptoKeyPair;
  const jwk = await globalThis.crypto.subtle.exportKey('jwk', pair.privateKey);
  return {
    publicKey: b64u(new Uint8Array(await globalThis.crypto.subtle.exportKey('raw', pair.publicKey))),
    privateKey: jwk.d!,
    subject: 'https://www.saloqo.com',
  };
}

describe('website notifications: encryption and VAPID (RFC 8291, RFC 8292)', () => {
  it("makes exactly the standard's worked example", async () => {
    const body = await encryptPayload(unb64u(RFC.plaintext), { p256dh: RFC.uaPublic, auth: RFC.auth }, {
      salt: unb64u(RFC.salt),
      sender: { publicKey: RFC.asPublic, privateKey: RFC.asPrivate },
    });
    expect(b64u(body)).toBe(RFC.body);
    // 86-byte header + 42 bytes of text and delimiter + 16-byte tag (the example's "Content-Length: 145" is one too many).
    expect(body.length).toBe(144);
  });

  it("reads the standard's example as the browser would", async () => {
    const plain = await decryptPayload(unb64u(RFC.body), { publicKey: RFC.uaPublic, privateKey: RFC.uaPrivate, auth: RFC.auth });
    expect(new TextDecoder().decode(plain)).toBe('When I grow up, I want to be a watermelon');
  });

  it('a fresh message reaches only the browser it was made for', async () => {
    const browser = await browserKeys();
    const other = await browserKeys();
    const text = JSON.stringify({ title: 'حجز جديد عبر الإنترنت', body: 'Aisha Rahman · 10:00 AM' });
    const body = await encryptPayload(new TextEncoder().encode(text), { p256dh: browser.publicKey, auth: browser.auth });
    expect(new TextDecoder().decode(await decryptPayload(body, browser))).toBe(text);
    await expect(decryptPayload(body, { ...other, auth: browser.auth })).rejects.toThrow();
    // Never the same twice: a new salt and sender key every time.
    const again = await encryptPayload(new TextEncoder().encode(text), { p256dh: browser.publicKey, auth: browser.auth });
    expect(b64u(again)).not.toBe(b64u(body));
  });

  it('signs for the push service it sends to, for 12 hours, with the app’s contact', async () => {
    const keys = await vapidPair();
    const now = Date.UTC(2026, 11, 16, 9, 0);
    const header = await vapidAuthorization('https://fcm.googleapis.com/fcm/send/abc', keys, now);
    expect(header).toMatch(new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${keys.publicKey}$`));
    const claims = JSON.parse(new TextDecoder().decode(unb64u(header.split('.')[1]!)));
    expect(claims).toEqual({ aud: 'https://fcm.googleapis.com', exp: now / 1000 + 12 * 3600, sub: 'https://www.saloqo.com' });
    expect(await checkVapid(header, 'https://fcm.googleapis.com', now)).toBe(true);
    expect(await checkVapid(header, 'https://web.push.apple.com', now)).toBe(false); // another push service
    expect(await checkVapid(header, 'https://fcm.googleapis.com', now + 13 * 3600 * 1000)).toBe(false); // expired
    const other = await vapidPair();
    expect(await checkVapid(header.replace(keys.publicKey, other.publicKey), 'https://fcm.googleapis.com', now)).toBe(false);
  });

  it('builds the request a push service expects', async () => {
    const browser = await browserKeys();
    const keys = await vapidPair();
    const { url, init } = await webPushRequest(
      { endpoint: 'https://updates.push.services.mozilla.com/wpush/v2/xyz', p256dh: browser.publicKey, auth: browser.auth },
      '{"title":"Test"}',
      keys,
    );
    const headers = init.headers as Record<string, string>;
    expect(url).toBe('https://updates.push.services.mozilla.com/wpush/v2/xyz');
    expect(init.method).toBe('POST');
    expect(headers['Content-Encoding']).toBe('aes128gcm');
    expect(headers.TTL).toBe(String(12 * 3600));
    expect(await checkVapid(headers.Authorization!, 'https://updates.push.services.mozilla.com')).toBe(true);
    expect(new TextDecoder().decode(await decryptPayload(init.body as Uint8Array, browser))).toBe('{"title":"Test"}');
  });

  it('sends no Topic header, which Apple may refuse', async () => {
    const browser = await browserKeys();
    const at = { endpoint: 'https://web.push.apple.com/x', p256dh: browser.publicKey, auth: browser.auth };
    expect((await webPushRequest(at, '{}', await vapidPair(), 300)).init.headers).not.toHaveProperty('Topic');
  });

  it('refuses keys that are not a browser’s', async () => {
    const browser = await browserKeys();
    await expect(encryptPayload(new Uint8Array(1), { p256dh: browser.publicKey.slice(0, 40), auth: browser.auth })).rejects.toThrow('bad_subscription_keys');
    await expect(encryptPayload(new Uint8Array(4000), { p256dh: browser.publicKey, auth: browser.auth })).rejects.toThrow('payload_too_large');
  });
});

describe('what the push service answered', () => {
  const apple = 'https://web.push.apple.com/PRIVATE-ADDRESS';
  const id = '0f8fad5b-d9cb-469f-a165-70867728950e';

  it('Apple accepted: the code and its number for the message, never an address', async () => {
    const answer = await pushAnswer(apple, new Response(null, { status: 201, headers: { 'apns-id': id, Location: 'https://web.push.apple.com/PRIVATE' } }));
    expect(answer).toEqual({ ok: true, status: 201, detail: `Apple HTTP 201, id ${id}` });
  });

  it('Apple refused: its own reason', async () => {
    const answer = await pushAnswer(apple, new Response('{"reason":"BadWebPushTopic"}', { status: 400 }));
    expect(answer).toEqual({ ok: false, status: 400, detail: 'Apple HTTP 400 BadWebPushTopic' });
  });

  it('other services: their words, without an address or a key', async () => {
    const secret = 'dQw4w9WgXcQ:APA91bHun4MxP5egoKMwt2KZFBaFUH-1RYqx';
    const google = await pushAnswer('https://fcm.googleapis.com/fcm/send/x', new Response(`<b>push subscription ${secret} at https://fcm.googleapis.com/fcm/send/${secret} has expired</b>`, { status: 410 }));
    expect(google.detail).toBe('Google HTTP 410 push subscription … at address has expired');
    expect((await pushAnswer('https://updates.push.services.mozilla.com/x', new Response('', { status: 503 }))).detail).toBe('Mozilla HTTP 503');
    expect((await pushAnswer('https://evilgoogleapis.com/x', new Response('x'.repeat(5), { status: 500, headers: { 'apns-id': 'not a number' } }))).detail).toBe('push service HTTP 500 xxxxx');
  });
});
