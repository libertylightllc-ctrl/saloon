/**
 * "Add Saloqo To Your Phone" (Web Push brief, 16 Dec 2026): the installed app is named Saloqo, has its icon in every
 * size phones and computers ask for, opens full screen, and starts at the app's Home (or sign-in), not the website's
 * front page (Arafath's answer, 16 Dec). The service worker is always fetched fresh, so a fix reaches every browser.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(__dirname, '../../..');
const read = (file: string) => JSON.parse(readFileSync(join(root, file), 'utf8'));
const manifest = read('public/manifest.webmanifest') as {
  id: string;
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  display: string;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
};
const vercel = read('vercel.json') as {
  rewrites: { source: string; missing?: { type: string; key: string }[]; destination: string }[];
  headers: { source: string; headers: { key: string; value: string }[] }[];
};

/** A PNG's width and height, from its header. */
function pngSize(file: string): string {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString('latin1')).toBe('PNG');
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

it('is called Saloqo, opens full screen, and starts at the app', () => {
  expect(manifest).toMatchObject({ id: '/', name: 'Saloqo', short_name: 'Saloqo', start_url: '/?app=1', scope: '/', display: 'standalone' });
});

it('has its icon in every size, each file the size it says', () => {
  const plain = manifest.icons.filter((i) => !i.purpose).map((i) => i.sizes);
  expect(plain).toEqual(['48x48', '72x72', '96x96', '128x128', '144x144', '152x152', '192x192', '256x256', '384x384', '512x512']);
  const maskable = manifest.icons.filter((i) => i.purpose === 'maskable').map((i) => i.sizes);
  expect(maskable).toEqual(['192x192', '512x512']);
  for (const icon of manifest.icons) {
    const file = join(root, 'public', icon.src);
    expect(existsSync(file)).toBe(true);
    expect(icon.type).toBe('image/png');
    expect(pngSize(file)).toBe(icon.sizes);
  }
});

it('the notification icon and badge the service worker names exist', () => {
  const worker = readFileSync(join(root, 'public/sw.js'), 'utf8');
  for (const src of worker.match(/\/icons\/[a-z0-9-]+\.png/g) ?? []) expect(existsSync(join(root, 'public', src))).toBe(true);
  expect(worker).toContain('/icons/icon-192.png');
  expect(worker).toContain('/icons/badge-96.png');
});

it('the start address opens the app, not the website’s front page', () => {
  const front = vercel.rewrites.find((r) => r.source === '/' && r.destination === '/site/en.html');
  expect(front?.missing).toContainEqual({ type: 'query', key: 'app' });
});

it('the service worker is never kept from an old visit', () => {
  const worker = vercel.headers.find((h) => h.source === '/sw.js');
  expect(worker?.headers).toContainEqual({ key: 'Cache-Control', value: 'no-cache' });
});

it('a customer’s own booking has its own icon, which opens that booking (Remind Me, Release 7)', () => {
  const booking = read('public/booking.webmanifest') as Partial<typeof manifest>;
  // Without a start address the icon opens the page it was made from.
  expect(booking.start_url).toBeUndefined();
  expect(booking.id).toBeUndefined();
  expect(booking).toMatchObject({ name: 'My Booking', scope: '/', display: 'standalone' });
  for (const icon of booking.icons!) expect(pngSize(join(root, 'public', icon.src))).toBe(icon.sizes);
});
