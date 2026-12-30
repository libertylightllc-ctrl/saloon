/**
 * The website with Starter, Advanced and Team on sale (22 Dec 2026), built against a stand-in price list: the three
 * plans and their prices, the lower prices first for a visitor in one of the 20 countries, /lower-prices in every
 * language, the calculator (its Plan box is always the plan priced) and no old price or claim left on the page.
 */
import type { Server } from 'node:http';

import { expect, test } from './support/fixtures';
import { LOWER, plansApi } from './support/plansApi';
import { useSite } from './support/site';

let api: Server;
const before = { url: process.env.EXPO_PUBLIC_SUPABASE_URL, key: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY };

test.beforeAll(async ({}, info) => {
  const port = 8890 + info.workerIndex;
  api = await plansApi(port);
  process.env.EXPO_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${port}`;
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY = 'stand-in';
});
const site = useSite(8990);
test.afterAll(() => {
  // Not set before (it then comes from .env): taken away again, not turned into the word "undefined".
  for (const [name, value] of [['EXPO_PUBLIC_SUPABASE_URL', before.url], ['EXPO_PUBLIC_SUPABASE_ANON_KEY', before.key]] as const) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  api?.close();
});

const from = (page: import('@playwright/test').Page, country: string) =>
  page.route('**/api/geo', (route) => route.fulfill({ json: { country } }));

test('the three standard prices, billed every 3 months, before tax; no old price or claim', async ({ page }) => {
  await from(page, 'GB');
  await page.goto(`${site()}/`);
  const pricing = page.locator('#pricing');
  for (const [plan, month, three, six, twelve] of [
    ['starter', '9.99', '29.97', '53.95', '95.90'],
    ['advanced', '19.99', '59.97', '107.95', '191.90'],
    ['team', '29.99', '89.97', '161.95', '287.90'],
  ]) {
    const card = page.getByTestId(`plan-standard-${plan}`);
    await expect(card.locator('.plan-price')).toHaveText(`USD\u00a0${month} a month`);
    await expect(card).toContainText(`Billed every 3 months: USD\u00a0${three}`);
    await expect(card).toContainText(`6 months: USD\u00a0${six} · save 10%`);
    await expect(card).toContainText(`12 months: USD\u00a0${twelve} · save 20%`);
    await expect(card).toContainText('Prices exclude VAT, GST and other taxes.');
  }
  await expect(page.getByTestId('plan-lower-starter')).toBeHidden();
  await expect(page.getByTestId('lower-link')).toContainText('Lower prices in India, Pakistan, Egypt, Brazil and 16 more countries');
  await expect(pricing).not.toContainText(/Every Feature On Every Plan|in every plan|139\.90|2\.99 a month for each extra person/);
  await expect(page.locator('details[data-faq="cost"]')).not.toContainText('every feature in every plan');
});

// 27 Dec 2026: AI tools read the text alone, where both lists stand one after the other.
test('both price lists carry their name in every language; search engines get the standard monthly prices', async ({ request, page }) => {
  for (const [lang, standard] of [['', 'Standard Prices'], ['ar', 'الأسعار العادية'], ['hi', 'सामान्य कीमतें'], ['ur', 'عام قیمتیں'], ['es', 'Precios estándar'], ['fr', 'Prix standard'], ['pt', 'Preços padrão']] as const) {
    const html = await (await request.get(`${site()}/${lang}`)).text();
    const names = new Intl.DisplayNames([lang || 'en'], { type: 'region' });
    const list = (name: string) => html.match(new RegExp(`data-testid="list-${name}">(.*?)</div>`, 's'))?.[1] ?? '';
    expect(list('standard')).toContain(standard);
    for (const code of LOWER) expect(list('lower')).toContain(names.of(code)!);
    // Each price in the answers has its list's name before it.
    expect(html).toMatch(new RegExp(`data-faq="price".*?<span class="p-std"><strong>${standard}\u00a0?:</strong>.*?<span class="p-low"><strong>`, 's'));
    const app = JSON.parse(html.match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)![1]!) as { offers: { name: string; price: string; description: string; priceSpecification: { price: string; unitCode: string } }[] };
    expect(app.offers.map((o) => [o.name, o.price, o.priceSpecification.price, o.priceSpecification.unitCode])).toEqual([['Starter', '9.99', '9.99', 'MON'], ['Advanced', '19.99', '19.99', 'MON'], ['Team', '29.99', '29.99', 'MON']]);
    for (const o of app.offers) expect(o.description).toContain(standard);
    expect(JSON.stringify(app.offers)).not.toMatch(/13\.99|5\.99/);
  }
  const llms = await (await request.get(`${site()}/llms.txt`)).text();
  expect(llms).toContain('- Standard prices: Starter USD 9.99 a month per branch for up to 5 people, then USD 2.99 for each person more; Advanced USD 19.99 a month per branch for up to 5 people; Team USD 29.99 a month per branch for 6 to 10 people');
  expect(llms).toMatch(/- Lower prices in 20 countries \(Argentina, .*India, .*Vietnam\), by the salon's country: Starter USD 5\.99 /);
  // A visitor sees one list and its name.
  await from(page, 'GB');
  await page.goto(`${site()}/`);
  await expect(page.getByTestId('list-standard')).toBeVisible();
  await expect(page.getByTestId('list-lower')).toBeHidden();
});

test('a visitor in a lower-price country sees those prices first, and can see the standard ones', async ({ page }) => {
  await from(page, 'IN');
  await page.goto(`${site()}/`);
  await expect(page.getByTestId('plan-lower-starter').locator('.plan-price')).toHaveText('USD\u00a05.99 a month');
  await expect(page.getByTestId('plan-standard-starter')).toBeHidden();
  await expect(page.getByTestId('your-country')).toContainText('Your price is set by your salon’s country.');
  await page.locator('[data-standard]').click();
  await expect(page.getByTestId('plan-standard-starter')).toBeVisible();
  await expect(page.getByTestId('plan-lower-starter')).toBeHidden();
});

// Owner, 31 Dec 2026: the page got a bigger footer, so on a phone four feature cards and the calculator wait behind a
// button. The starting price stands before the calculator's button, and the page itself still holds every word.
test('a phone: 9,750 px or less, the starting price before the calculator, and nothing gone from the page', async ({ page, request }) => {
  await from(page, 'GB');
  await page.goto(`${site()}/`);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(9750);
  const start = page.getByTestId('start-price');
  const calc = page.locator('[data-more-btn="calc"]');
  await expect(start.locator('span:visible')).toHaveText('From USD\u00a09.99 a month, billed every 3 months');
  await expect(calc).toHaveText('Work Out Your Price');
  expect((await start.boundingBox())!.y).toBeLessThan((await calc.boundingBox())!.y);
  await expect(page.locator('[data-calc-form]')).toBeHidden();
  if (process.env.E2E_SHOTS) {
    await page.screenshot({ path: 'e2e-results/shots/home-phone.png', fullPage: true });
    await page.locator('#features .smalls').screenshot({ path: 'e2e-results/shots/home-features.png' });
    await page.locator('#pricing .calc-more').screenshot({ path: 'e2e-results/shots/home-price.png' });
  }
  const cards = page.locator('.smalls .small');
  await expect(cards).toHaveCount(6);
  await expect(cards.filter({ visible: true })).toHaveCount(2);
  await page.locator('[data-more-btn="features"]').click();
  await expect(cards.filter({ visible: true })).toHaveCount(6);
  const html = await (await request.get(`${site()}/`)).text();
  for (const words of ['Work Out Your Price', 'data-calc-form', ...(await cards.locator('h3').allTextContents())]) expect(html).toContain(words.replace(/&/g, '&amp;'));

  await from(page, 'IN');
  await page.goto(`${site()}/`);
  await expect(start.locator('span:visible')).toHaveText('From USD\u00a05.99 a month, billed every 3 months');
  // A computer shows all of it at once, without buttons.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(cards.filter({ visible: true })).toHaveCount(6);
  await expect(page.locator('[data-calc-form]')).toBeVisible();
  await expect(calc).toBeHidden();
  await expect(start).toBeHidden();
});

test('/lower-prices lists every country in each language, fits a phone, and keeps the language', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await from(page, 'GB');
  for (const lang of ['', '/ar', '/hi', '/ur', '/es', '/fr', '/pt']) {
    await page.goto(`${site()}${lang}/lower-prices`);
    await expect(page.getByTestId('lower-countries').locator('li')).toHaveCount(LOWER.length);
    await expect(page.getByTestId('plan-lower-team').locator('.amt')).toHaveText('USD\u00a013.99');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    await expect(page.locator('footer .langs a[data-lang="ar"]')).toHaveAttribute('href', '/ar/lower-prices');
  }
});

test('the calculator prices the plan in its box: Starter grows, Advanced turns into Team, Team as before', async ({ page }) => {
  await from(page, 'GB');
  await page.goto(`${site()}/`);
  const total = page.locator('[data-calc-total]');
  const plan = page.locator('[data-calc="plan"]');
  const people = (n: number) => page.locator(`[data-calc-people="${n}"]`);
  const moved = page.locator('[data-calc-team]');
  const small = page.locator('[data-calc-small]');
  await page.locator('[data-more-btn="calc"]').click();
  await expect(plan.locator('option')).toHaveText(['Starter', 'Advanced', 'Team']);
  await expect(total).toHaveText('Total: USD\u00a029.97');

  // The owner's example: Starter with 4 and 7 people stays Starter.
  await page.locator('[data-calc="branches"]').selectOption('2');
  await people(1).selectOption('4');
  await people(2).selectOption('7');
  await expect(plan).toHaveValue('starter');
  await expect(total).toHaveText('Total: USD\u00a077.88');
  await expect(page.locator('[data-calc-each]')).toHaveText('USD\u00a025.96 a month');
  await expect(page.locator('[data-branch-price="2"]')).toHaveText('USD\u00a047.91');
  await expect(moved).toBeHidden();
  await expect(small).toBeHidden();
  await page.locator('[data-calc="months"]').selectOption('12');
  await expect(total).toHaveText('Total: USD\u00a0249.20');
  await page.locator('[data-calc="months"]').selectOption('3');

  // Advanced does not fit 7 people: the box itself says Team, and goes back when they fit again.
  await plan.selectOption('advanced');
  await expect(plan).toHaveValue('team');
  await expect(moved).toBeVisible();
  await expect(small).toBeVisible();
  await expect(total).toHaveText('Total: USD\u00a0149.94');
  await people(2).selectOption('5');
  await expect(plan).toHaveValue('advanced');
  await expect(moved).toBeHidden();
  await expect(total).toHaveText('Total: USD\u00a0119.94');

  // Team chosen by the visitor stays Team; each person above 10 is extra.
  await plan.selectOption('team');
  await expect(total).toHaveText('Total: USD\u00a0149.94');
  await people(1).selectOption('12');
  await expect(plan).toHaveValue('team');
  await expect(moved).toBeHidden();
  await expect(total).toHaveText('Total: USD\u00a0167.88');
});

test('the Starter card says what each person above 5 costs', async ({ page }) => {
  await from(page, 'GB');
  await page.goto(`${site()}/`);
  await expect(page.getByTestId('plan-standard-starter')).toContainText('up to 5 people who sign in, then USD\u00a02.99 a month for each person more');
  await expect(page.getByTestId('plan-lower-starter')).toContainText('then USD\u00a01.99 a month');
  await expect(page.getByTestId('plan-standard-advanced')).not.toContainText('for each person more');
});

// Review pictures, only when asked for (E2E_SHOTS=1): the price section and /lower-prices, two widths, five languages.
test('pictures of the prices', async ({ page, mode }) => {
  test.skip(!process.env.E2E_SHOTS || mode === 'ladies', 'review pictures only; the website has one look');
  test.setTimeout(400_000);
  let country = 'GB';
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country } }));
  for (const lang of ['en', 'ar', 'ur', 'es', 'pt']) {
    const base = `${site()}${lang === 'en' ? '' : `/${lang}`}`;
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 700 });
      for (const [name, at, from] of [['web-prices', '/', 'GB'], ['web-prices-india', '/', 'IN'], ['web-lower', '/lower-prices', 'GB']] as const) {
        country = from;
        await page.goto(`${base}${at}`);
        const target = at === '/' ? page.locator('#pricing') : page.locator('main');
        await target.scrollIntoViewIfNeeded();
        await page.waitForTimeout(700);
        await target.screenshot({ path: `e2e-results/plans/web/${name}-${lang}-${width}.jpg`, type: 'jpeg', quality: 70 });
      }
    }
  }
});
