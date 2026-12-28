import { createOwner, createStaff } from './support/api';
import { test } from './support/fixtures';
import { staffOn } from './support/ui';

test.setTimeout(900_000);
test('the day strip: arrows tell the truth after every load', async ({ page, mode }) => {
  const owner = await createOwner(mode, { openingCash: 10_000 });
  const cashier = await createStaff(owner, 'cashier');
  await staffOn(page, mode, owner.code, cashier.username, cashier.password);
  await page.addInitScript(() => {
    const w = window as unknown as { __log: string[] };
    w.__log = [];
    const t0 = performance.now();
    const say = (m: string) => w.__log.length < 400 && w.__log.push(`${Math.round(performance.now() - t0)} ${m}`);
    document.addEventListener('scroll', (e) => { const n = e.target as HTMLElement; if (n.scrollWidth > n.clientWidth + 2) say(`scroll event left=${n.scrollLeft} w=${n.clientWidth}/${n.scrollWidth}`); }, true);
    const to = Element.prototype.scrollTo; const own = Element.prototype.scroll;
    const wrap = (name: string, f: (...a: unknown[]) => void) => function (this: Element, ...a: unknown[]) { say(`${name} ${JSON.stringify(a)} from ${this.scrollLeft} w=${this.clientWidth}/${this.scrollWidth}`); return f.apply(this, a); };
    Element.prototype.scrollTo = wrap('scrollTo', to as never) as never; Element.prototype.scroll = wrap('scroll', own as never) as never;
    let was = '';
    const look = () => {
      const day = document.querySelector('[data-testid^="date-"]'); let r = day as HTMLElement | null;
      while (r && !(getComputedStyle(r).overflowX === 'auto' || getComputedStyle(r).overflowX === 'scroll')) r = r.parentElement;
      const box = r?.parentElement;
      const now = r ? `left=${Math.round(r.scrollLeft)} w=${r.clientWidth}/${r.scrollWidth} before=${!!box?.querySelector('[data-testid="scroll-before"]')} after=${!!box?.querySelector('[data-testid="scroll-after"]')}` : 'no strip';
      if (now !== was) { was = now; say(now); }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  const wrong: string[] = [];
  for (let i = 0; i < 30; i++) {
    await page.goto('/attendance');
    await page.locator('[data-testid^="date-"]').first().waitFor();
    await page.waitForLoadState('networkidle').catch(() => undefined);
    await page.waitForTimeout(300);
    const first = page.locator('[data-testid^="date-"]').first();
    const err = i % 2 ? await first.click({ timeout: 5_000 }).then(() => '', (e: Error) => `CLICK ${e.message.slice(0, 1200)}`)
      : await page.getByTestId('scroll-before').first().click({ timeout: 5_000 }).then(() => '', (e: Error) => `ARROW ${e.message.slice(0, 1200)}`);
    await page.waitForTimeout(900);
    const log = await page.evaluate(() => (window as unknown as { __log: string[] }).__log);
    const end = log.filter((l) => / left=\d+ w=.*before=/.test(l)).at(-1) ?? '';
    const m = /left=(\d+) .*before=(\w+)/.exec(end);
    if (i < 2) console.log(`NORMAL ${i}\n${log.join('\n')}`);
    if (err || !m || (Number(m[1]) > 2) !== (m[2] === 'true') || (i % 2 === 0 && Number(m[1]) > 150 && !log.some((l) => l.includes('scrollTo') && l.includes('smooth')))) wrong.push(`#${i} ${err}\n${log.join('\n')}`);
  }
  if (wrong.length) throw new Error(`${wrong.length} of 30 wrong\n${wrong.slice(0, 4).join('\n=====\n')}`);
  console.log('ALL 30 RIGHT');
});
