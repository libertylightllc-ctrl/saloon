/**
 * The website with Starter, Advanced and Team on sale (22 Dec 2026), built against a stand-in price list: the three
 * plans and their prices, each visitor the price for their own country, with no way to ask for another (owner, 1 Jan 2027),
 * the calculator (its Plan box is always the plan priced) and no old price or claim left on the page.
 */
import type { Server } from 'node:http';

import type { Page } from '@playwright/test';

import { expect, test } from './support/fixtures';
import { ownPrices, plansApi, visitorFrom } from './support/plansApi';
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

const from = visitorFrom;
const LANGS = ['', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'];
const TOPICS = ['pet-grooming-software', 'barbershop-software', 'beauty-salon-software', 'unisex-salon-software', 'spa-and-nail-salon-software', 'salon-software-uae'];
/** Words that would say that prices differ, in the page's languages. */
const LOWER_WORDS = /lower prices?|lower-prices|cheaper|costs? less|20 countries|16 more|standard prices?|أسعار أقل|سعر أقل|कम कीमत|کم قیمت|precios? más bajos?|prix réduits?|preços? menor/i;

/** The country choice of 31 Dec 2026 and its sentences, taken away the day after. */
const OLD_WORDS = /Change Country|Choose your country|Prices are for salons in|mobile number from that country/;

test('the three standard prices, billed every 3 months, before tax; no old price or claim', async ({ page }) => {
  await from(page, 'GB');
  await page.goto(`${site()}/`);
  const pricing = page.locator('#pricing');
  for (const [plan, month, three, six, twelve] of [
    ['starter', '9.99', '29.97', '53.95', '95.90'],
    ['advanced', '19.99', '59.97', '107.95', '191.90'],
    ['team', '29.99', '89.97', '161.95', '287.90'],
  ]) {
    const card = page.getByTestId(`plan-${plan}`);
    await expect(card.locator('.plan-price')).toHaveText(`USD\u00a0${month} a month`);
    await expect(card).toContainText(`Billed every 3 months: USD\u00a0${three}`);
    await expect(card).toContainText(`6 months: USD\u00a0${six} · save 10%`);
    await expect(card).toContainText(`12 months: USD\u00a0${twelve} · save 20%`);
    await expect(card).toContainText('Prices exclude VAT, GST and other taxes.');
  }
  await expect(pricing).toContainText('All prices are in US dollars.');
  await expect(pricing).toContainText('Your price depends on where your salon works.');
  await expect(pricing).not.toContainText(/Every Feature On Every Plan|in every plan|139\.90|2\.99 a month for each extra person/);
  await expect(page.locator('details[data-faq="cost"]')).not.toContainText('every feature in every plan');
});

for (const [country, name, starter, team, total] of [
  ['AE', 'the United Arab Emirates', '9.99', '29.99', '29.97'],
  ['IN', 'India', '5.99', '13.99', '17.97'],
  ['PK', 'Pakistan', '5.99', '13.99', '17.97'],
  ['GB', 'the United Kingdom', '9.99', '29.99', '29.97'],
  [null, null, '9.99', '29.99', '29.97'],
] as const) {
  test(`a visitor from ${name ?? 'an unknown country'} sees one price everywhere on the page`, async ({ page }) => {
    await from(page, country);
    await page.goto(`${site()}/`);
    await expect(page.getByTestId('plan-starter').locator('.plan-price')).toHaveText(`USD\u00a0${starter} a month`);
    await expect(page.getByTestId('plan-team').locator('.plan-price')).toHaveText(`USD\u00a0${team} a month`);
    await expect(page.locator('html')).not.toHaveAttribute('data-prices');
    // The questions, the starting price and the calculator say the same.
    await expect(page.locator('details[data-faq="price"] p').first()).toContainText(`Starter is USD\u00a0${starter} a month`);
    await expect(page.locator('details[data-faq="cost"] p').first()).toContainText(`starts at USD\u00a0${starter} a month`);
    await expect(page.getByTestId('start-price')).toHaveText(`From USD\u00a0${starter} a month, billed every 3 months`);
    await expect(page.locator('[data-calc-total]')).toHaveText(`Total: USD\u00a0${total}`);
    const text = await page.locator('body').evaluate((b) => (b as HTMLElement).innerText + [...b.querySelectorAll('details,[hidden]')].map((e) => e.textContent).join(' '));
    // Amounts that only the other prices have (India's Advanced costs what Starter costs in the UK).
    for (const other of starter === '9.99' ? ['5.99', '13.99', '17.97'] : ['19.99', '29.99', '89.97']) expect(text).not.toContain(other);
    expect(text).not.toMatch(LOWER_WORDS);
    expect(text).not.toMatch(OLD_WORDS);
  });
}

test('nothing on the page, in its address or on the device asks for another country, and an earlier choice is forgotten', async ({ page }) => {
  const asked: string[] = [];
  await from(page, 'GB', asked);
  await page.goto(`${site()}/`);
  await page.evaluate(() => sessionStorage.setItem('sq.country', 'IN'));
  for (const path of ['/?country=IN', '/barbershop-software?country=IN&p_country=IN#pricing']) {
    await page.goto(`${site()}${path}`);
    await expect(page.locator('html')).not.toHaveAttribute('data-prices');
    await expect(page.locator('[data-fig="starter.m"]').first()).toHaveText('USD\u00a09.99');
  }
  expect(await page.evaluate(() => sessionStorage.getItem('sq.country'))).toBeNull();
  await expect(page.locator('select[data-country]')).toHaveCount(0);
  expect(asked.length).toBeGreaterThanOrEqual(3);
  for (const body of asked) expect(body).toBe('{}');
  // The page about the UAE says the same amount in dirhams.
  await page.goto(`${site()}/salon-software-uae`);
  await expect(page.locator('.topic-price .about').first()).toHaveText('about AED\u00a037 a month');
});

/** Without amounts nothing is said about them: taxes and dollars wait too; what the plans have in common stays. */
async function noPriceNotes(page: Page) {
  const pricing = page.locator('#pricing');
  await expect(pricing.getByText('Prices exclude VAT, GST and other taxes.').filter({ visible: true })).toHaveCount(0);
  await expect(pricing.getByText('All prices are in US dollars.').filter({ visible: true })).toHaveCount(0);
  await expect(pricing.getByText('Same features on Advanced and Team.')).toBeVisible();
}

test('while the price is on its way its place is empty, and the first amount that shows is the right one', async ({ page }) => {
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country: 'IN' } }));
  await page.route('**/rest/v1/rpc/public_prices*', async (route) => {
    await new Promise((r) => setTimeout(r, 4000));
    await route.fulfill({ json: ownPrices('IN') });
  });
  // Every amount a visitor could see, from the first drawing on.
  await page.addInitScript(() => {
    const seen = ((window as unknown as { seen: string[] }).seen = [] as string[]);
    const look = () => {
      for (const el of document.querySelectorAll('[data-fig],[data-calc-total],[data-branch-price]'))
        if (getComputedStyle(el).visibility === 'visible' && el.textContent && !seen.includes(el.textContent)) seen.push(el.textContent);
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await page.goto(`${site()}/`);
  const amount = page.getByTestId('plan-starter').locator('.amt');
  await page.waitForTimeout(2500); // longer than the old wait of a second and a half
  await expect(amount).toBeHidden();
  await expect(page.getByTestId('start-price')).toBeHidden();
  await noPriceNotes(page);
  await expect(page.locator('#pricing .price-later')).toBeHidden();
  if (process.env.E2E_SHOTS) await page.addStyleTag({ content: '.site-header{position:static!important}.floating{display:none!important}' });
  if (process.env.E2E_SHOTS) await page.locator('#pricing').screenshot({ path: 'e2e-results/shots/prices-waiting-390.png' });
  await expect(amount).toHaveText('USD\u00a05.99', { timeout: 10_000 });
  await expect(amount).toBeVisible();
  const seen = await page.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen).toContain('USD\u00a05.99');
  for (const other of ['29.99', '19.99', '89.97', '2.99']) expect(seen.filter((t) => t.includes(`\u00a0${other}`))).toEqual([]);
});

test('no answer at all: no amount, a kind sentence, and the right price when the connection is back', async ({ page }) => {
  let down = true;
  await page.route('**/api/geo', (route) => route.fulfill({ json: { country: 'IN' } }));
  await page.route('**/rest/v1/rpc/public_prices*', (route) => (down ? route.abort() : route.fulfill({ json: ownPrices('IN') })));
  await page.goto(`${site()}/`);
  const later = page.locator('#pricing .price-later');
  await expect(later).toBeVisible({ timeout: 15_000 });
  await expect(later).toHaveText('You see your price before you pay.');
  // No half sentence: the lines with an amount and the calculator are gone, and the question about the price answers kindly.
  await expect(page.getByTestId('plan-starter').locator('.plan-price')).toBeHidden();
  await expect(page.getByTestId('start-price')).toBeHidden();
  await noPriceNotes(page);
  await page.locator('details[data-faq="price"] summary').click();
  await expect(page.locator('details[data-faq="price"] p').filter({ visible: true })).toHaveText('You see your price before you pay.');
  const amount = page.getByTestId('plan-starter').locator('.amt');
  await expect(amount).toBeHidden();
  if (process.env.E2E_SHOTS) await page.addStyleTag({ content: '.site-header{position:static!important}.floating{display:none!important}' });
  if (process.env.E2E_SHOTS) await page.locator('#pricing').screenshot({ path: 'e2e-results/shots/prices-no-answer-390.png' });
  down = false;
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(amount).toHaveText('USD\u00a05.99');
  await expect(page.locator('#pricing').getByText('All prices are in US dollars.')).toBeVisible();
  await expect(page.getByTestId('plan-starter').getByText('Prices exclude VAT, GST and other taxes.')).toBeVisible();
  await expect(page.locator('#pricing .price-later')).toBeHidden();
});

test('nothing in any page, for search engines or for AI tools names lower prices or their countries', async ({ request }) => {
  const read = async (path: string) => (await request.get(`${site()}${path}`)).text();
  for (const path of [...LANGS.map((l) => `/${l}`), ...TOPICS.map((t) => `/${t}`)]) {
    const html = await read(path);
    const rest = html;
    expect(rest, path).not.toMatch(OLD_WORDS);
    expect(rest, path).not.toMatch(/data-country|country-pick|api\/prices/);
    expect(rest, path).not.toMatch(LOWER_WORDS);
    expect(rest, path).not.toMatch(/data-lower|p-low|"lower"|USD.(5\.99|13\.99)|(?<!\d)(1797|4197)(?!\d)/);
    const lang = LANGS.includes(path.slice(1)) ? path.slice(1) || 'en' : 'en';
    const names = new Intl.DisplayNames([lang], { type: 'region' });
    for (const code of ['PK', 'BR', 'NP', 'VN']) expect(rest, `${path} ${code}`).not.toContain(names.of(code)!);
  }
  const app = JSON.parse((await read('/')).match(/<script type="application\/ld\+json"[^>]*>(.*?)<\/script>/s)![1]!) as { offers: { name: string; price: string; priceSpecification: { price: string; unitCode: string } }[] };
  expect(app.offers.map((o) => [o.name, o.price, o.priceSpecification.price, o.priceSpecification.unitCode])).toEqual([['Starter', '9.99', '9.99', 'MON'], ['Advanced', '19.99', '19.99', 'MON'], ['Team', '29.99', '29.99', 'MON']]);
  const llms = await read('/llms.txt');
  expect(llms).toContain('- Prices: Starter USD 9.99 a month per branch for up to 5 people, then USD 2.99 for each person more; Advanced USD 19.99 a month per branch for up to 5 people; Team USD 29.99 a month per branch for 6 to 10 people');
  expect(llms).toContain('- Your price depends on where your salon works.');
  for (const text of [llms, await read('/sitemap.xml'), await read('/robots.txt')]) expect(text).not.toMatch(LOWER_WORDS);
});

test('/lower-prices leads for good to the prices on the home page, in the same language', async ({ request }) => {
  for (const lang of LANGS) {
    const answer = await request.get(`${site()}${lang && `/${lang}`}/lower-prices`, { maxRedirects: 0 });
    expect(answer.status()).toBe(308);
    expect(answer.headers().location).toBe(`/${lang}#pricing`);
  }
});

// Owner, 31 Dec 2026: the page got a bigger footer, so on a phone four feature cards and the calculator wait behind a
// button. The starting price stands before the calculator's button, and the page itself still holds every word.
test('a phone: 9,750 px or less, the starting price before the calculator, and nothing gone from the page', async ({ page, request }) => {
  await from(page, 'GB');
  await page.goto(`${site()}/`);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(9750);
  const start = page.getByTestId('start-price');
  const calc = page.locator('[data-more-btn="calc"]');
  await expect(start).toHaveText('From USD\u00a09.99 a month, billed every 3 months');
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
  await expect(start).toHaveText('From USD\u00a05.99 a month, billed every 3 months');
  // A computer shows all of it at once, without buttons.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(cards.filter({ visible: true })).toHaveCount(6);
  await expect(page.locator('[data-calc-form]')).toBeVisible();
  await expect(calc).toBeHidden();
  await expect(start).toBeHidden();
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
  await expect(page.getByTestId('plan-starter')).toContainText('up to 5 people who sign in, then USD\u00a02.99 a month for each person more');
  await expect(page.getByTestId('plan-advanced')).not.toContainText('for each person more');
});

// Review pictures, only when asked for (E2E_SHOTS=1): the price section on a phone and a computer.
test('pictures of the prices', async ({ page, mode }) => {
  test.skip(!process.env.E2E_SHOTS || mode === 'ladies', 'review pictures only; the website has one look');
  test.setTimeout(400_000);
  const shoot = async (name: string, path: string, from: string | null, width: number, part = '#pricing') => {
    await visitorFrom(page, from);
    await page.setViewportSize({ width, height: width > 900 ? 860 : 844 });
    await page.goto(`${site()}${path}`);
    await page.addStyleTag({ content: '.site-header{position:static!important}.floating{display:none!important}' });
    await page.locator(part).scrollIntoViewIfNeeded();
    await page.waitForTimeout(700);
    await page.locator(part).screenshot({ path: `e2e-results/shots/prices-${name}-${width}.png` });
  };
  for (const [name, from] of [['uae', 'AE'], ['india', 'IN'], ['pakistan', 'PK'], ['uk', 'GB'], ['unknown', null]] as const) await shoot(name, '/', from, 390);
  await shoot('uae', '/', 'AE', 1280);
  await shoot('india', '/', 'IN', 1280);
  for (const [lang, from] of [['ar', 'AE'], ['hi', 'IN'], ['ur', 'PK'], ['es', 'MX'], ['fr', 'FR'], ['pt', 'BR']] as const) await shoot(lang, `/${lang}`, from, 390);
  await shoot('topic', '/barbershop-software', 'IN', 390, '#price');
  await shoot('topic-uae', '/salon-software-uae', 'AE', 390, '#price');
});
