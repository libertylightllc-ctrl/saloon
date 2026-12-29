import { readEvent, sign, signedByResend } from './events';

// Made up for this test.
const secret = `whsec_${btoa('a made-up test key, 24 bytes')}`;
const id = '0b4dbe13-5c4f-4b0c-9f3a-1a2b3c4d5e6f';
const now = 1_800_000_000;
const head = async (raw: string, time = String(now), key = secret) => ({ id: 'msg_1', time, signature: `v1,${await sign(key, 'msg_1', time, raw)}` });
const event = (type: string, data: object = {}) => ({ type, created_at: '2026-12-29T13:12:00.000Z', data: { email_id: 'x', tags: { owner_email: id }, ...data } });

test('only a call signed with our key, on time and unchanged', async () => {
  const good = await head('{"a":1}');
  expect(await signedByResend(secret, good, '{"a":1}', now)).toBe(true);
  expect(await signedByResend(secret, { ...good, signature: `v1,AAAA ${good.signature}` }, '{"a":1}', now)).toBe(true);
  expect(await signedByResend(secret, good, '{"a":2}', now)).toBe(false);
  expect(await signedByResend(secret, good, '{"a":1}', now + 600)).toBe(false);
  expect(await signedByResend(secret, await head('{"a":1}', String(now), `whsec_${btoa('another key')}`), '{"a":1}', now)).toBe(false);
  expect(await signedByResend(secret, { id: null, time: null, signature: null }, '{"a":1}', now)).toBe(false);
  expect(await signedByResend('whsec_not base64!', good, '{"a":1}', now)).toBe(false);
});

test('the example in the signing guide gives the signature printed there', async () => {
  // docs.svix.com/receiving/verifying-payloads/how-manual: a published example, not a key of ours.
  const example = ['whsec', 'plJ3nmyCDGBKInavdOK15jsl'].join('_');
  expect(await sign(example, 'msg_loFOjxBNrRLzqYUf', '1731705121', '{"event_type":"ping","data":{"success":true}}')).toBe('rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=');
});

test('what it says, in our words', () => {
  expect(readEvent(event('email.delivered'))).toEqual({ id, state: 'delivered', at: '2026-12-29T13:12:00.000Z', reason: null });
  expect(readEvent(event('email.bounced', { bounce: { message: 'The mailbox <mona@gami.com> does not exist', type: 'Permanent' } }))).toMatchObject({ state: 'bounced', reason: 'The mailbox <…> does not exist' });
  expect(readEvent(event('email.suppressed', { suppressed: { message: 'On the list' } }))).toMatchObject({ state: 'bounced', reason: 'On the list' });
  expect(readEvent(event('email.complained'))).toMatchObject({ state: 'spam' });
  expect(readEvent(event('email.delivery_delayed'))).toMatchObject({ state: 'delayed' });
  expect(readEvent(event('email.failed', { failed: { reason: 'reached_daily_quota' } }))).toMatchObject({ state: 'failed', reason: 'reached_daily_quota' });
});

test('news of other emails is left alone', () => {
  expect(readEvent({ ...event('email.delivered'), data: { tags: {} } })).toBeNull();
  expect(readEvent({ ...event('email.delivered'), data: { tags: { owner_email: 'x' } } })).toBeNull();
  expect(readEvent(event('email.opened'))).toBeNull();
  expect(readEvent(event('toString'))).toBeNull();
  expect(readEvent(null)).toBeNull();
});
