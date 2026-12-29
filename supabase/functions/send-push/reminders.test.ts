import { answersLine, reminderPayload, reminderTitle, sendReminders, type Reminder, type ReminderResult } from './reminders';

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
      return { ok: a < 300, status: a, detail: `Apple HTTP ${a}` };
    },
    record: async (results) => void kept.push(...results),
    now,
  });
  return { sent, kept: Object.fromEntries(kept.map((k) => [k.id, k])) };
}

test('each device has its own result: sent, gone, or to try again', async () => {
  const { sent, kept } = await run({ a: 201, b: 410, c: 500, d: new Error('failed: https://fcm.googleapis.com/secret') });
  expect(sent).toBe(1);
  expect(kept.a).toMatchObject({ ok: true, gone: false, detail: 'Apple HTTP 201' });
  expect(kept.b).toMatchObject({ ok: false, gone: true });
  expect(kept.c).toMatchObject({ ok: false, gone: false, detail: 'Apple HTTP 500' });
  expect(kept.d!.detail).toContain('address');
  expect(kept.d!.detail).not.toContain('secret');
});

test('nothing new is started when the time is over', async () => {
  let clock = 0;
  const { kept } = await run({ a: 201, b: 201 }, () => (clock += 9_000));
  expect(Object.keys(kept)).toEqual([]);
});

test('every answer of a run is handed over once, and a fault there stops nothing', async () => {
  const handed: ReminderResult[][] = [];
  const how = { send: async () => ({ ok: true, status: 201, detail: 'Apple HTTP 201' }), record: async () => undefined };
  await sendReminders([reminder('a'), reminder('b')], { ...how, answers: async (all) => void handed.push(all) });
  expect(handed.map((h) => h.map((r) => r.id).sort())).toEqual([['a', 'b']]);
  expect(await sendReminders([reminder('a')], { ...how, answers: async () => { throw new Error('down'); } })).toBe(1);
});

test('the line for System Health always fits', () => {
  const result = (detail: string | null): ReminderResult => ({ id: 'a', kind: 'day', start_at: '', ok: true, gone: false, detail });
  expect(answersLine([result('Apple HTTP 201, id 1'), result(null)])).toBe('Booking reminder: Apple HTTP 201, id 1; no answer');
  const long = answersLine(Array.from({ length: 100 }, () => result('Apple HTTP 201, id 0f8fad5b-d9cb-469f-a165-70867728950e')));
  expect(long.length).toBeLessThanOrEqual(500);
  expect(long).toMatch(/; and 9\d more$/);
});

test('the notification opens the private link and holds nothing else', () => {
  expect(JSON.parse(reminderPayload(reminder('a'), { title: 'Your booking', body: 'Thu 14 Jan · 4:30 PM' }))).toEqual({
    title: 'Your booking', body: 'Thu 14 Jan · 4:30 PM', url: '/booking/abcdefghijklmnopqrstuvwx', id: 'a-day', type: 'booking_reminder',
  });
});

test('the title is the salon’s name; without one, the words as before', () => {
  expect(reminderTitle({ ...reminder('a'), salon: ' Glow Studio ' }, 'Your Booking')).toBe('Glow Studio');
  expect(reminderTitle({ ...reminder('a'), salon: '  ' }, 'Your Booking')).toBe('Your Booking');
  expect(reminderTitle(reminder('a'), 'Your Booking')).toBe('Your Booking');
});
