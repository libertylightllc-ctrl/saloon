import { reminderPayload, sendReminders, type Reminder, type ReminderResult } from './reminders';

const reminder = (id: string): Reminder => ({
  id, kind: 'day', start_at: '2027-01-14T12:30:00Z', timezone: 'Asia/Dubai', token: 'abcdefghijklmnopqrstuvwx', language: 'en',
  web: { endpoint: `https://fcm.googleapis.com/${id}`, p256dh: 'p', auth: 'a' }, ttl: 600,
});

async function run(answers: Record<string, number | Error>, now?: () => number) {
  const kept: ReminderResult[] = [];
  const sent = await sendReminders(Object.keys(answers).map(reminder), {
    send: async (r) => {
      const a = answers[r.id]!;
      if (a instanceof Error) throw a;
      return { ok: a < 300, status: a };
    },
    record: async (results) => void kept.push(...results),
    now,
  });
  return { sent, kept: Object.fromEntries(kept.map((k) => [k.id, k])) };
}

test('each device has its own result: sent, gone, or to try again', async () => {
  const { sent, kept } = await run({ a: 201, b: 410, c: 500, d: new Error('failed: https://fcm.googleapis.com/secret') });
  expect(sent).toBe(1);
  expect(kept.a).toMatchObject({ ok: true, gone: false, detail: null });
  expect(kept.b).toMatchObject({ ok: false, gone: true });
  expect(kept.c).toMatchObject({ ok: false, gone: false, detail: 'HTTP 500' });
  expect(kept.d!.detail).toContain('address');
  expect(kept.d!.detail).not.toContain('secret');
});

test('nothing new is started when the time is over', async () => {
  let clock = 0;
  const { kept } = await run({ a: 201, b: 201 }, () => (clock += 9_000));
  expect(Object.keys(kept)).toEqual([]);
});

test('the notification opens the private link and holds nothing else', () => {
  expect(JSON.parse(reminderPayload(reminder('a'), { title: 'Your booking', body: 'Thu 14 Jan · 4:30 PM' }))).toEqual({
    title: 'Your booking', body: 'Thu 14 Jan · 4:30 PM', url: '/booking/abcdefghijklmnopqrstuvwx', id: 'a-day', type: 'booking_reminder',
  });
});
