/**
 * What is wrong with a page's layout right now (owner's layout brief, 28 Dec 2026, point C10). Four faults, each one line:
 *   sideways  something goes on to the side and no round arrow says so, or the page itself is wider than the screen
 *   tab       a tab or a choice that cannot be reached: it is outside what shows, and its row does not scroll
 *   cut       words that do not fit where they stand ("RIVER ROAD PET...")
 *   touch     two columns of a table without clear space between them
 */
import type { Page } from '@playwright/test';

/** Words that may be shortened, and why: the whole of them is one tap away or beside them. */
const MAY_BE_SHORT = [
  // A booking's block is as high as the booking is long; a tap opens all of it.
  '[data-testid^="cal-item-"]',
  '[data-testid^="cal-body-"]',
];

export async function layoutFaults(page: Page): Promise<string[]> {
  return page.evaluate((short) => {
    const faults = new Set<string>();
    const wide = window.innerWidth;
    const live = (el: Element) => {
      if (el.closest('[aria-hidden="true"], [inert]')) return false;
      const box = el.getBoundingClientRect();
      if (box.width < 1 || box.height < 1) return false;
      // Words for screen readers only: nobody sees them.
      if (box.width <= 1.5 && box.height <= 1.5) return false;
      const look = getComputedStyle(el);
      if (look.position === 'absolute' && (/rect\(0|rect\(1px/.test(look.clip) || /inset\(50%/.test(look.clipPath))) return false;
      return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    };
    const name = (el: Element) => {
      const own = el.closest('[data-testid]')?.getAttribute('data-testid');
      const words = ((el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
      return `${own ?? el.tagName.toLowerCase()}${words ? ` “${words}”` : ''}`;
    };
    const slides = (el: Element) => /auto|scroll/.test(getComputedStyle(el).overflowX);

    if (document.documentElement.scrollWidth > wide + 1) faults.add(`sideways: the page is ${document.documentElement.scrollWidth} px wide`);

    const all = [...document.body.querySelectorAll('*')].filter(live);
    for (const el of all) {
      // 1. Goes on to the side without the sign. A pixel or two of rounding is not "more".
      if (slides(el) && el.scrollWidth > el.clientWidth + 2 && !el.matches('input, textarea')) {
        const at = Math.abs(el.scrollLeft);
        const arrows = [...(el.parentElement?.querySelectorAll('[data-testid^="scroll-"]') ?? [])].map((a) => a.getAttribute('data-testid'));
        if (at > 2 && !arrows.includes('scroll-before')) faults.add(`sideways: ${name(el)} has more before, no arrow`);
        if (at < el.scrollWidth - el.clientWidth - 2 && !arrows.includes('scroll-after')) faults.add(`sideways: ${name(el)} has ${el.scrollWidth - el.clientWidth - at} px more after, no arrow (${el.clientWidth} of ${el.scrollWidth})`);
      }
      // 2. Outside what shows, in a row that does not move.
      if (el.matches('[role="tab"], [role="radio"], [role="button"], button, a, input')) {
        const box = el.getBoundingClientRect();
        for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
          if (slides(up)) break;
          const s = getComputedStyle(up);
          if (!/hidden|clip/.test(s.overflowX)) continue;
          const frame = up.getBoundingClientRect();
          if (box.left < frame.left - 2 || box.right > frame.right + 2) faults.add(`tab: ${name(el)} is outside its row`);
        }
        if (box.right <= 0 || box.left >= wide) {
          let moves = false;
          for (let up = el.parentElement; up; up = up.parentElement) moves ||= slides(up);
          if (!moves) faults.add(`tab: ${name(el)} is off the screen`);
        }
      }
      // 3. Words that do not fit.
      const says = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (says && !el.closest(short.join(','))) {
        const s = getComputedStyle(el);
        const hides = /hidden|clip/.test(s.overflowX) || /hidden|clip/.test(s.overflowY);
        const clamp = s.webkitLineClamp !== 'none' && s.webkitLineClamp !== '';
        if (hides && s.position !== 'absolute' && (el.scrollWidth > el.clientWidth + 1 || (clamp && el.scrollHeight > el.clientHeight + 2))) faults.add(`cut: ${name(el)}`);
      }
    }

    // 4. Columns that touch: the words of two cells side by side in a row of a table.
    const inkOf = (cell: Element) => {
      const r = document.createRange();
      r.selectNodeContents(cell);
      const boxes = [...r.getClientRects()].filter((b) => b.width > 0 && b.height > 0);
      return boxes.length ? { from: Math.min(...boxes.map((b) => b.left)), to: Math.max(...boxes.map((b) => b.right)), top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)) } : null;
    };
    for (const row of all) {
      const look = getComputedStyle(row);
      if (row.tagName !== 'TR' && !(look.display === 'flex' && look.flexDirection.startsWith('row'))) continue;
      // Cells are plain words side by side; buttons, icons and cards keep their own space.
      const cells = [...row.children].filter((c) => live(c) && (c as HTMLElement).innerText?.trim() && (row.tagName === 'TR' || c.childElementCount === 0));
      const clear = cells.length > 3 || row.tagName === 'TR' ? 8 : 3;
      const inks = cells.map((c) => ({ c, ink: inkOf(c) })).filter((x) => x.ink);
      inks.sort((a, b) => a.ink!.from - b.ink!.from);
      for (let i = 1; i < inks.length; i++) {
        const a = inks[i - 1]!, b = inks[i]!;
        if (a.ink!.bottom <= b.ink!.top || b.ink!.bottom <= a.ink!.top) continue;
        if (b.ink!.from - a.ink!.to < clear) faults.add(`touch: ${name(a.c)} and ${name(b.c)}`);
      }
    }
    return [...faults];
  }, MAY_BE_SHORT);
}
