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
  const wrong: string[] = [];
  const kinds: Record<string, number> = {};
  const state = () =>
    page.evaluate(() => {
      let r = document.querySelector('[data-testid^="date-"]') as HTMLElement | null;
      while (r && !/auto|scroll/.test(getComputedStyle(r).overflowX)) r = r.parentElement;
      const box = r!.parentElement!;
      return { left: Math.round(r!.scrollLeft), room: r!.scrollWidth - r!.clientWidth, before: !!box.querySelector('[data-testid="scroll-before"]'), after: !!box.querySelector('[data-testid="scroll-after"]') };
    });
  const until = Date.now() + 8 * 60_000;
  let n = 0;
  for (; Date.now() < until; n++) {
    // Exactly as the sweep does it: load, settle, wait for the button, tap with 5 seconds, look 0.9 seconds later.
    await page.goto('/attendance');
    await page.locator('[data-testid^="date-"]').first().waitFor({ timeout: 60_000 });
    await page.waitForLoadState('networkidle').catch(() => undefined);
    const arrow = n % 2 === 1;
    const target = arrow ? page.getByRole('button', { name: 'Show Previous', exact: true }).first() : page.locator('[data-testid^="date-"]').first();
    await target.waitFor({ state: 'visible', timeout: 10_000 }).catch(() => undefined);
    const start = await state();
    const t = Date.now();
    const err = await target.click({ timeout: 5_000 }).then(() => '', (e: Error) => `CLICK ${e.message.slice(0, 3000)}`);
    const took = Date.now() - t;
    await page.waitForTimeout(900);
    const soon = await state();
    const still = arrow && !err && soon.left === start.left;
    const lie = (s: typeof soon) => s.left > 3 !== s.before || s.left < s.room - 3 !== s.after;
    if (err || still || lie(soon)) {
      await page.waitForTimeout(4_000);
      const late = await state();
      const k = `${arrow ? 'arrow' : 'day'}${err ? ' click' : ''}${still ? ' still' : ''}${lie(soon) ? ' lie' : ''}${lie(late) ? ' LIE LATER' : ''}`;
      kinds[k] = (kinds[k] ?? 0) + 1;
      const log = await page.evaluate(() => (window as unknown as { __log: string[] }).__log);
      wrong.push(`#${n} ${k} took=${took} start=${JSON.stringify(start)} soon=${JSON.stringify(soon)} late=${JSON.stringify(late)} ${err}\n${log.join('\n')}`);
    }
  }
  console.log(`LOADS ${n} WRONG ${wrong.length} ${JSON.stringify(kinds)}`);
  if (wrong.length) throw new Error(`${wrong.length} of ${n} wrong\n${wrong.slice(0, 3).join('\n=====\n')}`);
});
