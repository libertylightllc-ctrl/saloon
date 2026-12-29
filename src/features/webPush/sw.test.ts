/**
 * public/sw.js, run against a fake browser (Web Push brief, 16 Dec 2026): a message becomes a Saloqo notification;
 * a tap brings an open Saloqo page to the right screen, or opens one there; only this site's own screens are ever
 * opened; and the worker never answers page requests (no caching, no offline copy).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const CODE = readFileSync(join(__dirname, '../../../public/sw.js'), 'utf8');
const ORIGIN = 'https://www.saloqo.com';

type Listener = (event: Record<string, unknown>) => void;

interface FakeClient {
  url: string;
  focus: jest.Mock;
  navigate: jest.Mock;
  postMessage: jest.Mock;
}

/** The page answers the worker's "open" message, as the app does (usePush.web.ts). */
function client(url: string, answers: boolean): FakeClient {
  return {
    url,
    focus: jest.fn(async () => undefined),
    navigate: jest.fn(async () => undefined),
    postMessage: jest.fn((_message: unknown, ports: { postMessage: (m: unknown) => void }[]) => {
      if (answers) ports[0]!.postMessage('opened');
    }),
  };
}

/** A fresh worker: its listeners, the notifications it showed, the windows it opened. */
function worker(open: FakeClient[] = []) {
  const listeners: Record<string, Listener> = {};
  const shown: { title: string; options: Record<string, unknown> }[] = [];
  const openWindow = jest.fn(async () => null);
  class MessageChannel {
    port1: { onmessage: ((e: { data: unknown }) => void) | null } = { onmessage: null };
    port2 = { postMessage: (data: unknown) => this.port1.onmessage?.({ data }) };
  }
  const self = {
    location: { origin: ORIGIN },
    addEventListener: (type: string, fn: Listener) => (listeners[type] = fn),
    skipWaiting: jest.fn(),
    registration: {
      showNotification: jest.fn(
        async (title: string, options: Record<string, unknown>) =>
          void shown.push({ title, options }),
      ),
    },
    clients: { claim: jest.fn(), matchAll: jest.fn(async () => open), openWindow },
  };
  runInNewContext(CODE, { self, URL, MessageChannel, setTimeout, clearTimeout, Promise });

  const run = async (type: string, event: Record<string, unknown>) => {
    let done: Promise<unknown> = Promise.resolve();
    listeners[type]!({ ...event, waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  const push = (data: unknown) =>
    run('push', {
      data:
        data === undefined
          ? null
          : {
              json: () => (typeof data === 'string' ? JSON.parse(data) : data),
              text: () => String(data),
            },
    });
  const tap = (url: unknown) =>
    run('notificationclick', { notification: { close: jest.fn(), data: { url } } });
  return { listeners, shown, openWindow, push, tap };
}

it('only shows notifications and opens screens: it never answers page requests', () => {
  const { listeners } = worker();
  expect(Object.keys(listeners).sort()).toEqual([
    'activate',
    'install',
    'notificationclick',
    'push',
  ]);
  expect(listeners.fetch).toBeUndefined();
});

it('shows a message as a Saloqo notification with its icon, badge and screen', async () => {
  const w = worker();
  await w.push({
    title: 'New online booking',
    body: 'Omar Visitor · Fri 18 Dec, 12:00 PM',
    url: '/queue',
    id: 'n-1',
    type: 'online_booking',
  });
  expect(w.shown).toEqual([
    {
      title: 'New online booking',
      options: {
        body: 'Omar Visitor · Fri 18 Dec, 12:00 PM',
        icon: '/icons/icon-192.png',
        badge: '/icons/badge-96.png',
        vibrate: [200, 100, 200],
        tag: 'n-1',
        data: { url: '/queue' },
      },
    },
  ]);
});

it('a message without words still says Saloqo; another site’s address is never kept', async () => {
  const w = worker();
  await w.push(undefined);
  await w.push({ title: 'Hi', url: '//elsewhere.example/x' });
  await w.push({ title: 'Hi', url: 'https://elsewhere.example/x' });
  await w.push({ title: 'Hi', url: '/\\elsewhere.example' });
  expect(w.shown.map((s) => [s.title, (s.options.data as { url: string }).url])).toEqual([
    ['Saloqo', '/'],
    ['Hi', '/'],
    ['Hi', '/'],
    ['Hi', '/'],
  ]);
});

it('a tap with Saloqo open: that page comes forward and shows the screen itself (nothing typed is lost)', async () => {
  const page = client(`${ORIGIN}/sales`, true);
  const w = worker([page]);
  await w.tap('/cash-closing/2026-12-16');
  expect(page.focus).toHaveBeenCalled();
  expect(page.postMessage).toHaveBeenCalledWith(
    { saloqo: 'open', url: '/cash-closing/2026-12-16' },
    [expect.objectContaining({ postMessage: expect.any(Function) })],
  );
  expect(page.navigate).not.toHaveBeenCalled();
  expect(w.openWindow).not.toHaveBeenCalled();
});

it('a page that cannot answer is moved to the screen', async () => {
  const page = client(`${ORIGIN}/`, false);
  const w = worker([page]);
  await w.tap('/approvals');
  expect(page.navigate).toHaveBeenCalledWith(`${ORIGIN}/approvals`);
  expect(w.openWindow).not.toHaveBeenCalled();
});

it('with no Saloqo page open (another site does not count), it opens one on the screen', async () => {
  const other = client('https://elsewhere.example/', true);
  const w = worker([other]);
  await w.tap('/console?tab=support');
  expect(other.postMessage).not.toHaveBeenCalled();
  expect(w.openWindow).toHaveBeenCalledWith(`${ORIGIN}/console?tab=support`);
});

it('a tap never opens another site', async () => {
  const w = worker();
  await w.tap('//elsewhere.example/x');
  await w.tap(undefined);
  expect(w.openWindow.mock.calls).toEqual([[`${ORIGIN}/`], [`${ORIGIN}/`]]);
});
