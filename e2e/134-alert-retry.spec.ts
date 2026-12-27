/**
 * Alerts that are not lost (migration 235), with the real alert sender against the stand-in push service: a slow
 * answer, no answer, an error, an error that goes away, and several runs at the same time. The every-minute job of the
 * local database runs too, as on live.
 */
import { admin, createOwner } from './support/api';
import { uid } from './support/env';
import { expect, test } from './support/fixtures';
import { pushDevice } from './support/webPush';

/** A browser whose push service behaves in a certain way (functions/push-sink). */
function device(kind: string) {
  const d = pushDevice();
  return { ...d, endpoint: d.endpoint.replace('/push-sink/web/', `/push-sink/web/${kind}/`) };
}

async function salon(mode: 'gents' | 'ladies', kinds: string[]) {
  const owner = await createOwner(mode);
  const { data } = await admin.from('members').select('id').eq('business_id', owner.businessId).eq('role', 'owner').single();
  const devices = kinds.map(device);
  for (const d of devices) {
    const added = await owner.client.rpc('register_web_push', {
      p_business: owner.businessId, p_branch: owner.branchId, p_endpoint: d.endpoint, p_p256dh: d.p256dh, p_auth: d.auth, p_language: 'en',
    });
    if (added.error) throw added.error;
  }
  const alert = async () => {
    const made = await admin
      .from('notifications')
      .insert({ business_id: owner.businessId, member_id: data!.id, type: 'online_booking', title: 'New online booking', body: `Omar ${uid()}` })
      .select('id')
      .single();
    if (made.error) throw made.error;
    return made.data.id as string;
  };
  return { devices, alert };
}

const send = () => admin.functions.invoke('send-push', { body: {} });
const state = async (alert: string) =>
  (await admin.from('notifications').select('pushed_at, push_tries, next_push_at, push_failed_at').eq('id', alert).single()).data!;
const results = async (alert: string, endpoint?: string) => {
  const { data } = await admin.from('push_deliveries').select('token, status, detail').eq('notification_id', alert).order('created_at');
  return (data ?? []).filter((d) => !endpoint || d.token === endpoint);
};
const statuses = async (alert: string, endpoint?: string) => (await results(alert, endpoint)).map((r) => r.status);
/** The waiting time before the next try is over. */
const due = (alert: string) =>
  admin.from('notifications').update({ next_push_at: new Date(Date.now() - 1000).toISOString() }).eq('id', alert).is('pushed_at', null).is('push_failed_at', null);
/** Runs the sender until this alert's run has ended with `tries` tries. */
async function tried(alert: string, tries: number) {
  await expect
    .poll(async () => {
      await send();
      const s = await state(alert);
      return s.push_tries >= tries && (await results(alert)).filter((r) => r.status !== 'ok').length >= tries;
    }, { timeout: 60_000, intervals: [1_000] })
    .toBe(true);
}

test('a slow answer: marked as sent only after it went, and sent once', async ({ mode }) => {
  const { devices, alert } = await salon(mode, ['slow']);
  const one = await alert();
  const going = send();
  await expect.poll(async () => (await state(one)).push_tries, { intervals: [100] }).toBe(1);
  expect((await state(one)).pushed_at).toBeNull(); // on its way, not yet there
  await going;
  await expect.poll(async () => (await state(one)).pushed_at, { timeout: 30_000 }).not.toBeNull();
  expect(await statuses(one, devices[0]!.endpoint)).toEqual(['ok']);
});

test('no answer: the run ends in time, the other browser has it, and only the silent one is tried again', async ({ mode }) => {
  test.setTimeout(180_000);
  const { devices, alert } = await salon(mode, ['silent', 'good']);
  const one = await alert();
  const began = Date.now();
  await send();
  expect(Date.now() - began).toBeLessThan(20_000);
  await tried(one, 1);
  expect((await results(one, devices[0]!.endpoint))[0]).toMatchObject({ status: 'error', detail: 'no answer in 6 seconds' });
  expect((await state(one)).pushed_at).toBeNull();
  await due(one);
  await tried(one, 2);
  expect(await statuses(one, devices[1]!.endpoint)).toEqual(['ok']);
});

test('an error: four tries, then it is given up and System Health says why', async ({ mode }) => {
  test.setTimeout(240_000);
  const { devices, alert } = await salon(mode, ['error', 'good']);
  const one = await alert();
  for (const n of [1, 2, 3, 4]) {
    await tried(one, n);
    if (n < 4) await due(one);
  }
  await expect
    .poll(async () => {
      await admin.rpc('give_up_alerts');
      return (await state(one)).push_failed_at;
    }, { timeout: 30_000 })
    .not.toBeNull();
  await due(one);
  await send();
  expect(await statuses(one, devices[0]!.endpoint)).toEqual(['error', 'error', 'error', 'error']);
  expect(await statuses(one, devices[1]!.endpoint)).toEqual(['ok']);
  expect((await state(one)).pushed_at).toBeNull();
  const { data: lines } = await admin.from('health_log').select('detail').eq('kind', 'push').eq('ok', false);
  expect(lines!.some((l) => /not sent \(.*online_booking.*\)/.test(l.detail!))).toBe(true);
  expect(lines!.some((l) => l.detail!.includes('http'))).toBe(false);
});

test('an error that goes away: it arrives with the next try', async ({ mode }) => {
  test.setTimeout(180_000);
  const until = Date.now() + 25_000;
  const { devices, alert } = await salon(mode, [`from-${until}`]);
  const one = await alert();
  await tried(one, 1);
  await expect.poll(() => Date.now() > until, { timeout: 40_000 }).toBe(true);
  await due(one);
  await send();
  await expect.poll(async () => (await state(one)).pushed_at, { timeout: 30_000 }).not.toBeNull();
  const all = await statuses(one, devices[0]!.endpoint);
  expect(all.filter((s) => s === 'ok')).toHaveLength(1);
  expect(all.at(-1)).toBe('ok');
});

test('five runs at the same time: every alert goes to every browser exactly once', async ({ mode }) => {
  test.setTimeout(180_000);
  const { alert } = await salon(mode, ['good', 'slow']);
  const alerts = await Promise.all(Array.from({ length: 15 }, alert));
  await Promise.all(Array.from({ length: 5 }, send));
  await expect
    .poll(async () => (await Promise.all(alerts.map(state))).filter((s) => s.pushed_at).length, { timeout: 90_000, intervals: [2_000] })
    .toBe(15);
  for (const one of alerts) {
    const got = await results(one);
    expect(got.map((g) => g.status)).toEqual(['ok', 'ok']);
    expect(new Set(got.map((g) => g.token)).size).toBe(2);
  }
});
