/**
 * Every visit to a booking page (saloqo.com/b/<link>) comes here (vercel.json): the app's page with this salon's title,
 * description and picture in it (owner's fix list D1), so WhatsApp, Instagram, iMessage, search engines and anything
 * else that reads the link sees the salon, not Saloqo. A link the salon used before sends people on to its current one
 * for good (D3). Nothing about the visitor is read or kept.
 *
 * Website fixes of 12 Dec 2026, Part A, so search engines never list copies of Saloqo's own page:
 * - a link no salon has (never had, or booking switched off, salon closed or its plan ended) answers 404, not listed,
 *   titled "Page not found – Saloqo" like any other missing page (owner, 12 Dec);
 * - a salon with no services to book answers as usual, not listed;
 * - when the database cannot be asked, 503 ("try again soon"), so a real salon's page is neither dropped nor listed
 *   as Saloqo's.
 * People still get the app's page every time; it says itself when a link does not work.
 */
import { bookingPage, SLUG, storageUrl } from './_lib/bookingData';
import { english, previewHtml, previewMeta, withPreview, type PreviewMeta } from './_lib/bookingPreview';

// The app's page, kept for a few minutes per running copy of this function.
let spa: { html: string; at: number } | null = null;

async function appPage(origin: string): Promise<string | null> {
  if (spa && Date.now() - spa.at < 5 * 60_000) return spa.html;
  try {
    const response = await fetch(`${origin}/spa.html`, { signal: AbortSignal.timeout(3000) });
    const html = response.ok ? await response.text() : '';
    if (!/<\/head>/i.test(html)) return null;
    spa = { html, at: Date.now() };
    return html;
  } catch {
    return null;
  }
}

function page(html: string | null, meta: PreviewMeta, status: number, cache: string, extra: Record<string, string> = {}): Response {
  return new Response(html ? withPreview(html, meta) : previewHtml(meta), {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': cache, ...extra },
  });
}

export async function GET(request: Request): Promise<Response> {
  const address = new URL(request.url);
  const slug = (address.searchParams.get('slug') ?? '').toLowerCase().slice(0, 60);
  const [lookup, html] = await Promise.all([bookingPage(slug), appPage(address.origin)]);
  if (lookup.moved) {
    // Permanent, but browsers keep it only an hour: the salon may take its old link back.
    return new Response(null, {
      status: 301,
      headers: { location: `/b/${lookup.moved}`, 'cache-control': 'public, max-age=3600, s-maxage=600' },
    });
  }
  if (lookup.failed && SLUG.test(slug)) {
    return page(html, { ...previewMeta(slug, null, storageUrl()), noindex: true }, 503, 'no-store', { 'retry-after': '120' });
  }
  if (!lookup.page) {
    // A salon that switches booking on is listed again within a minute.
    const missing = { title: english('meta.notFound.title'), description: english('booking.noSuchLink') };
    return page(html, { ...previewMeta(slug, null, storageUrl()), ...missing, noindex: true }, 404, 'public, max-age=0, s-maxage=60');
  }
  const empty = !lookup.page.services?.length;
  const meta = { ...previewMeta(slug, lookup.page, storageUrl()), noindex: empty };
  return page(html, meta, 200, 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400');
}
