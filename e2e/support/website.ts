/** The website a browser goes to after signing out (e2e/131-sign-out.spec.ts). */
import type { Page } from '@playwright/test';

/** The server is scripts/serve-web.mjs, with the real website and Vercel's rules. */
export const REAL_SITE = process.env.E2E_REAL_SITE === '1';

/** The website at "/" and "/ar", unless the server has the real one. Notes the cookies each page load arrived with. */
export async function website(page: Page): Promise<string[]> {
  const seen: string[] = [];
  page.on('request', (r) => {
    if (r.isNavigationRequest() && ['/', '/ar'].includes(new URL(r.url()).pathname)) void r.allHeaders().then((h) => seen.push(h.cookie ?? ''));
  });
  if (!REAL_SITE) {
    await page.route(
      (url) => url.pathname === '/' || url.pathname === '/ar',
      (route) =>
        route.request().isNavigationRequest()
          ? route.fulfill({ contentType: 'text/html', body: `<html lang="${route.request().url().endsWith('/ar') ? 'ar' : 'en'}"><h1 id="hero-title">Website</h1></html>` })
          : route.fallback(),
    );
  }
  return seen;
}
