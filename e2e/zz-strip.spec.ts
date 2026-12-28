import { admin, createOwner, createStaff } from './support/api';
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
    let node: Element | null = null;
    const say = (m: string) => w.__log.length < 400 && w.__log.push(`${Math.round(performance.now() - t0)} ${m}`);
    document.addEventListener('scroll', (e) => { const n = e.target as HTMLElement; if (n.scrollWidth > n.clientWidth + 2) say(`scroll event left=${n.scrollLeft} w=${n.clientWidth}/${n.scrollWidth}`); }, true);
    const to = Element.prototype.scrollTo; const own = Element.prototype.scroll;
    const wrap = (name: string, f: (...a: unknown[]) => void) => function (this: Element, ...a: unknown[]) { say(`${name} ${JSON.stringify(a)} from ${this.scrollLeft} w=${this.clientWidth}/${this.scrollWidth}`); return f.apply(this, a); };
    Element.prototype.scrollTo = wrap('scrollTo', to as never) as never; Element.prototype.scroll = wrap('scroll', own as never) as never;
    let was = '';
    const look = () => {
      const day = document.querySelector('[data-testid^="date-"]'); let r = day as HTMLElement | null;
      while (r && !(getComputedStyle(r).overflowX === 'auto' || getComputedStyle(r).overflowX === 'scroll')) r = r.parentElement;
      if (r && r !== node) { say(node ? 'NEW ROW NODE' : 'row node'); node = r; }
      const box = r?.parentElement;
      const now = r ? `left=${Math.round(r.scrollLeft)} w=${r.clientWidth}/${r.scrollWidth} before=${!!box?.querySelector('[data-testid="scroll-before"]')} after=${!!box?.querySelector('[data-testid="scroll-after"]')}` : 'no strip';
      if (now !== was) { was = now; say(now); }
      requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  });
  await owner.client.rpc('create_appointment', { p: { branch_id: owner.branchId, kind: 'walk_in', guest_name: 'Strip Walk-in', service_ids: [(await admin.from('services').select('id').eq('business_id', owner.businessId).limit(1).single()).data!.id] } });
  const cdp = await page.context().newCDPSession(page);
  const wrong: string[] = [];
  const kinds: Record<string, number> = {};
  const until = Date.now() + 9 * 60_000;
  let n = 0;
  for (; Date.now() < until; n++) {
    const slow = [1, 4, 10][n % 3]!;
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: slow });
    await page.goto('/attendance');
    await page.locator('[data-testid^="date-"]').first().waitFor({ timeout: 60_000 });
    if (n % 2) await page.waitForLoadState('networkidle').catch(() => undefined);
    const first = page.locator('[data-testid^="date-"]').first();
    let err = '';
    if (n % 4 !== 3) err = await first.click({ timeout: 8_000 }).then(() => '', (e: Error) => `CLICK ${e.message.slice(0, 1500)}`);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await page.waitForTimeout(700);
    const truth = await page.evaluate(() => {
      let r = document.querySelector('[data-testid^="date-"]') as HTMLElement | null;
      while (r && !/auto|scroll/.test(getComputedStyle(r).overflowX)) r = r.parentElement;
      const box = r!.parentElement!;
      return { left: r!.scrollLeft, room: r!.scrollWidth - r!.clientWidth, before: !!box.querySelector('[data-testid="scroll-before"]'), after: !!box.querySelector('[data-testid="scroll-after"]'), log: (window as unknown as { __log: string[] }).__log };
    });
    const stale = (truth.left > 3) !== truth.before || (truth.left < truth.room - 3) !== truth.after;
    if (err || stale) {
      const k = `${err ? 'click' : ''}${stale ? ' stale' : ''} slow=${slow}`;
      kinds[k] = (kinds[k] ?? 0) + 1;
      wrong.push(`#${n} ${k} left=${truth.left}/${truth.room} before=${truth.before} after=${truth.after} ${err}\n${truth.log.join('\n')}`);
    }
  }
  console.log(`LOADS ${n} WRONG ${wrong.length} ${JSON.stringify(kinds)}`);
  if (wrong.length) throw new Error(`${wrong.length} of ${n} wrong\n${wrong.slice(0, 3).join('\n=====\n')}`);
});
