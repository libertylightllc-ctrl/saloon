/** One run of the alert sender (owner's job of 27 Dec 2026): every result is written down, a slow or silent device
 * holds up nobody else, and nothing new is started once the time is nearly up. */
import { sendAlerts, STOP_AFTER_MS, WAIT_MS, whyNot, type Alert, type Delivery } from './send';

const words = () => ({ title: 'New online booking', body: 'Omar' });
const target = (endpoint: string) => ({ endpoint, p256dh: 'p', auth: 'a' });
const line = (id: string, token: string, status = 'ok'): Delivery => ({ notification_id: id, token, status, ticket: null, detail: null, ...words() });
const run = (alerts: Alert[], over: Partial<Parameters<typeof sendAlerts>[1]> = {}) => {
  const saved: Delivery[] = [];
  return sendAlerts(alerts, {
    words,
    phones: async (batch) => batch.map((m) => line(m.alert.id, m.token)),
    browser: async (a, t) => line(a.id, t.endpoint),
    record: async (r) => void saved.push(...r),
    ...over,
  }).then((end) => ({ end, saved }));
};

it('sends to phones and browsers and writes down each one', async () => {
  const { end, saved } = await run([{ id: '1', tokens: ['p1', 'p2'], web: [target('w1')] }, { id: '2', tokens: [], web: [target('w2')] }]);
  expect(saved.map((s) => s.token).sort()).toEqual(['p1', 'p2', 'w1', 'w2']);
  expect(end).toEqual({ tried: expect.arrayContaining(['1', '2']), notStarted: [], messages: 4, delivered: 4 });
});

it('a failed device is counted as tried, not as delivered', async () => {
  const { end, saved } = await run([{ id: '1', tokens: [], web: [target('bad'), target('good')] }], {
    browser: async (a, t) => line(a.id, t.endpoint, t.endpoint === 'bad' ? 'error' : 'ok'),
  });
  expect(end).toMatchObject({ tried: ['1'], messages: 2, delivered: 1 });
  expect(saved.find((s) => s.token === 'bad')?.status).toBe('error');
});

it('a silent device does not hold up the others: their results are saved before it ends', async () => {
  let free = () => undefined as void;
  const silent = new Promise<void>((r) => (free = r));
  const saved: string[] = [];
  const going = sendAlerts([{ id: '1', tokens: ['phone'], web: [target('silent'), ...Array.from({ length: 30 }, (_, i) => target(`w${i}`))] }], {
    words,
    phones: async (b) => b.map((m) => line(m.alert.id, m.token)),
    browser: async (a, t) => (t.endpoint === 'silent' ? silent.then(() => line(a.id, 'silent', 'error')) : line(a.id, t.endpoint)),
    record: async (r) => void saved.push(...r.map((x) => x.token)),
  });
  await new Promise((r) => setTimeout(r, 20));
  expect(saved).toHaveLength(31);
  free();
  expect((await going).messages).toBe(32);
});

it('starts nothing new when the time is nearly up; those alerts are given back', async () => {
  let clock = 0;
  const alerts = Array.from({ length: 30 }, (_, i) => ({ id: String(i), tokens: [], web: [target(`w${i}`)] }));
  const { end } = await run(alerts, { now: () => clock, browser: async (a, t) => ((clock += 1_000), line(a.id, t.endpoint)) });
  expect(end.tried.length).toBeGreaterThan(0);
  expect(end.notStarted.length).toBeGreaterThan(0);
  expect(end.tried.length + end.notStarted.length).toBe(30);
  // The database waits 20 seconds: the last start plus the longest wait stay well inside it.
  expect(STOP_AFTER_MS + WAIT_MS).toBeLessThanOrEqual(15_000);
});

it('saving is tried once more, and never stops the run', async () => {
  let calls = 0;
  const { end } = await run([{ id: '1', tokens: ['p'], web: [] }], { record: async () => { calls += 1; throw new Error('busy'); } });
  expect(calls).toBe(2);
  expect(end.tried).toEqual(['1']);
});

it('says why in short, without the address of the browser', () => {
  expect(whyNot(Object.assign(new Error('x'), { name: 'TimeoutError' }))).toBe('no answer in 6 seconds');
  expect(whyNot(new TypeError('error sending request for url (https://fcm.googleapis.com/fcm/send/secret-part)'))).not.toContain('secret');
});
