/** Google's sign-in button and the pages with a title of their own. The home page is the website: 58-website-pages. */
import { expect, test } from './support/fixtures';
import { chooseType, id } from './support/ui';

test('"Continue With Google" shows only when Google is switched on, and sends people to Google and back to the site', async ({ page, mode }) => {
  // The local database has Google off: no button.
  await chooseType(page, mode);
  await expect(id(page, 'google-sign-in')).toHaveCount(0);

  // Switched on (as on the hosted project once Google is set up): the button appears on sign-in and sign-up.
  await page.route('**/auth/v1/settings', async (route) => {
    const res = await route.fetch();
    const body = (await res.json()) as { external: Record<string, boolean> };
    await route.fulfill({ response: res, json: { ...body, external: { ...body.external, google: true } } });
  });
  let authorize = '';
  await page.route('**/auth/v1/authorize**', (route) => {
    authorize = route.request().url();
    return route.fulfill({ contentType: 'text/html', body: '<p>Google</p>' });
  });
  await page.reload();
  await expect(id(page, 'google-sign-in')).toBeVisible();
  // Google's light button (Google's branding rules): white, whatever the salon look.
  await expect(id(page, 'google-sign-in')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  await id(page, 'link-sign-up').click();
  await expect(id(page, 'google-sign-in')).toBeVisible();
  const site = new URL(page.url()).origin;
  await id(page, 'google-sign-in').click();
  await expect.poll(() => authorize).toContain('provider=google');
  expect(new URL(authorize).searchParams.get('redirect_to')).toBe(`${site}/`);
});

test('contact, privacy and terms have their own titles; an address that does not exist says so and is kept out of search engines', async ({ page }) => {
  for (const [path, title] of [['/privacy', 'Privacy policy – Saloqo'], ['/terms', 'Terms of use – Saloqo'], ['/contact', 'Contact Saloqo']] as const) {
    await page.goto(path);
    await expect(page).toHaveTitle(title);
  }
  await page.goto('/no-such-page');
  await expect(id(page, 'not-found')).toBeVisible();
  await expect(page).toHaveTitle('Page not found – Saloqo');
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');
  await id(page, 'not-found-home').click();
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
