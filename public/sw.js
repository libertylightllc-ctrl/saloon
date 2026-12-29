/*
 * Saloqo's service worker (website notifications, 16 Dec 2026). It does two things only: shows a notification when
 * one arrives, and opens the right screen when it is tapped. No page caching and no offline mode: it has no fetch
 * handler, so every page still comes from the network exactly as before.
 */
/** A screen of this site ("/queue"), never another site's address ("//example.com"). */
function ownPath(url) {
  return typeof url === 'string' && url.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\') ? url : '/';
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch (e) {
    message = { body: event.data ? event.data.text() : '' };
  }
  const title = typeof message.title === 'string' && message.title ? message.title : 'Saloqo';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof message.body === 'string' ? message.body : '',
      icon: '/icons/icon-192.png',
      badge: '/icons/badge-96.png',
      // Android; the phone's own settings decide about the sound.
      vibrate: [200, 100, 200],
      tag: typeof message.id === 'string' ? message.id : undefined,
      data: { url: ownPath(message.url) },
    }),
  );
});

/** Asks an open Saloqo page to show the screen itself (no reload, so nothing typed is lost); true when it did. */
function askPage(client, url) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(false), 1500);
    channel.port1.onmessage = () => {
      clearTimeout(timer);
      resolve(true);
    };
    client.postMessage({ saloqo: 'open', url }, [channel.port2]);
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(ownPath(event.notification.data && event.notification.data.url), self.location.origin);
  event.waitUntil(
    (async () => {
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      // Saloqo already open: bring it forward on that screen. Otherwise open it there.
      for (const client of open) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        await client.focus();
        if (await askPage(client, target.pathname + target.search)) return;
        if ('navigate' in client) {
          try {
            await client.navigate(target.href);
            return;
          } catch (e) {
            // A page this worker does not control yet cannot be moved; a new window opens below.
          }
        }
      }
      await self.clients.openWindow(target.href);
    })(),
  );
});
