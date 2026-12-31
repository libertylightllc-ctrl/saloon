/**
 * "Add Saloqo To Your Phone" (Web Push brief, 16 Dec 2026): the installed app is named Saloqo, has its icon in every
 * size phones and computers ask for, opens full screen, and starts at the app's Home (or sign-in), not the website's
 * front page (the owner's answer, 16 Dec). The service worker is always fetched fresh, so a fix reaches every browser.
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

it('each private page of a customer has its own icon, which opens that page (a booking, a card, a receipt, a gift card, a report card)', () => {
  const pages = read('src/config/privatePages.json') as { path: string; name: string; manifest: string }[];
  expect(pages.map((p) => p.path)).toEqual(['booking', 'card', 'r', 'gift', 'report-card']);
  for (const page of pages) {
    const own = read(`public${page.manifest}`) as Partial<typeof manifest>;
    // Without a start address the icon opens the page it was made from; no file holds anyone's link.
    expect(own.start_url).toBeUndefined();
    expect(own.id).toBeUndefined();
    expect(own).toMatchObject({ name: page.name, short_name: page.name, scope: '/', display: 'standalone' });
    // A phone shows about this many letters under an icon.
    expect(page.name.length).toBeLessThanOrEqual(12);
    for (const icon of own.icons!) expect(pngSize(join(root, 'public', icon.src))).toBe(icon.sizes);
  }
  // The server sends each its own page, before the rule that sends the app's page.
  const order = vercel.rewrites.map((r) => r.destination);
  const rule = order.indexOf('/site/private-:page.html');
  expect(vercel.rewrites[rule]!.source).toBe('/:page(booking|card|gift|report-card|r)/:token');
  // Not to be listed by search engines.
  const unlisted = vercel.headers.find((h) => h.source === '/(booking|card|gift|report-card|r)/(.*)');
  expect(unlisted?.headers).toContainEqual({ key: 'X-Robots-Tag', value: 'noindex, nofollow' });
  expect(rule).toBeLessThan(vercel.rewrites.findIndex((r) => r.source.startsWith('/:route(')));
});

it('the visitor counter never gets a private link', () => {
  const html = readFileSync(join(root, 'public/index.html'), 'utf8');
  const code = /window\.va\('beforeSend', (function[\s\S]*?\n {6}\})\);/.exec(html)![1]!;
  const clean = new Function(`return (${code})`)() as (event: { url: string }) => { url: string };
  const site = 'https://www.saloqo.com';
  for (const path of ['booking', 'card', 'r', 'gift', 'report-card']) expect(clean({ url: `${site}/${path}/abc-123?view=1` }).url).toBe(`${site}/${path}/private-link`);
  for (const path of ['/', '/b/palm', '/reports', '/gift-cards', '/customers/1']) expect(clean({ url: site + path }).url).toBe(site + path);
});
