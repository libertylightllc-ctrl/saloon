import { sendConsoleAlerts, type ConsolePhone, type ConsoleResult, type ConsoleTaken } from './consoleAlerts';

const phone = (id: string, language = 'en'): ConsolePhone => ({ id, language, endpoint: `https://fcm.googleapis.com/${id}`, p256dh: 'p', auth: 'a' });
const alert = (id: string, phones: ConsolePhone[] | null) => ({ id, kind: 'new_salon', at: '2026-12-28T14:56:00Z', salon: 'Glow', code: 'glow-1', phones });

async function run(taken: ConsoleTaken, answers: Record<string, number | Error> = {}, now?: () => number) {
  const sent: { to: string; payload: Record<string, string> }[] = [];
  const kept: ConsoleResult[] = [];
  const count = await sendConsoleAlerts(taken, {
    words: (a, language) => ({ title: a ? a.kind : 'first', body: language }),
    send: async (p, payload) => {
      const a = answers[p.id] ?? 201;
      if (a instanceof Error) throw a;
      sent.push({ to: p.id, payload: JSON.parse(payload) as Record<string, string> });
      return { ok: a < 300, status: a, detail: `HTTP ${a}` };
    },
    record: async (results) => void kept.push(...results),
    now,
  });
  return { count, sent, kept };
}

test('each phone gets it once, in its language, with the way to the salon', async () => {
  const { count, sent } = await run({ alerts: [alert('a', [phone('one'), phone('two', 'ar')])], tests: [] });
  expect(count).toBe(2);
  expect(sent.map((s) => [s.to, s.payload.body])).toEqual([['one', 'en'], ['two', 'ar']]);
  expect(sent[0]!.payload).toMatchObject({ url: '/console?tab=salons&salon=glow-1', id: 'a', type: 'console_alert' });
});

test('a test goes to its phone and opens the list', async () => {
  const { sent, kept } = await run({ alerts: [], tests: [phone('one')] });
  expect(sent[0]!.payload).toMatchObject({ title: 'first', url: '/console?tab=alerts' });
  expect(kept).toEqual([{ alert: null, phone: 'one', ok: true, gone: false, detail: 'HTTP 201' }]);
});

test('one that fails stops no other, and no address is kept', async () => {
  const { count, kept } = await run(
    { alerts: [alert('a', [phone('gone'), phone('down'), phone('fine')]), alert('b', null)], tests: [] },
    { gone: 410, down: new Error('failed: https://fcm.googleapis.com/secret') },
  );
  expect(count).toBe(1);
  expect(kept.find((k) => k.phone === 'gone')).toMatchObject({ ok: false, gone: true });
  expect(kept.find((k) => k.phone === 'down')!.detail).not.toContain('secret');
});

test('nothing new is started when the time is over', async () => {
  let clock = 0;
  expect((await run({ alerts: [alert('a', [phone('one')])], tests: [] }, {}, () => (clock += 9_000))).sent).toEqual([]);
});
