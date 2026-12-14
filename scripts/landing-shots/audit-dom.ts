/**
 * The A-to-Z audit's checks inside the page (owner's request of 14 Dec 2026; branch ci-audit only, never merged).
 * `inPageAudit` runs in the browser: it reads what a person sees on the screen (or in the open pop-up) and lists what
 * looks wrong. Each flagged element gets a `data-audit-flag` attribute so a second screenshot can outline it.
 * The words it compares against come from `wordsFor` (the app's own translation files), put on the page once.
 */

export interface Finding {
  kind: string;
  text: string;
  detail?: string;
  /** x, y, width, height on the screenshot. */
  box?: [number, number, number, number];
}

export interface Words {
  /** Every English text that the language has its own (different) word for. */
  english: string[];
  /** Every text of the language itself. */
  own: string[];
  /** Every translation key, to catch a raw key on screen. */
  keys: string[];
}

type Flat = Record<string, string>;

export function flatten(obj: Record<string, unknown>, prefix = '', out: Flat = {}): Flat {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v as Record<string, unknown>, key, out);
    else if (typeof v === 'string') out[key] = v;
  }
  return out;
}

/** The words the checks need for `lang`, from the flattened translation files. */
export function wordsFor(all: Record<string, Flat>, lang: string): Words {
  const en = all.en!;
  const mine = all[lang]!;
  const own = new Set(Object.values(mine).map((v) => v.trim()));
  const english = new Set<string>();
  if (lang !== 'en') {
    for (const [key, value] of Object.entries(en)) {
      const v = value.trim();
      // Only whole texts with letters and no {{…}}: those are what reach the screen unchanged.
      if (!/[A-Za-z]{2}/.test(v) || v.includes('{{') || own.has(v)) continue;
      if (mine[key] !== undefined && mine[key]!.trim() === v) continue; // the same in both (a brand, "PIN")
      english.add(v);
    }
  }
  return { english: [...english], own: [...own], keys: Object.keys(en) };
}

/**
 * Runs in the page. `dialogOnly`: check only the top pop-up. `currency`: the salon's currency code (an "AED" on a
 * dollar salon is wrong).
 */
export function inPageAudit(arg: {
  lang: string;
  dialogOnly: boolean;
  currency: string;
}): Finding[] {
  type W = Window & {
    __auditWords?: Record<string, Words>;
    __auditSets?: Record<string, { english: Set<string>; own: Set<string>; keys: Set<string> }>;
  };
  const w = window as W;
  const words = w.__auditWords?.[arg.lang];
  w.__auditSets ??= {};
  const sets = (w.__auditSets[arg.lang] ??= {
    english: new Set(words?.english ?? []),
    own: new Set(words?.own ?? []),
    keys: new Set(words?.keys ?? []),
  });
  const out: Finding[] = [];
  const seen = new Set<string>();
  const add = (kind: string, el: Element | null, text: string, detail?: string) => {
    const key = `${kind}|${text}|${detail ?? ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    let box: Finding['box'];
    if (el) {
      const r = el.getBoundingClientRect();
      box = [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)];
      el.setAttribute('data-audit-flag', kind);
    }
    out.push({ kind, text: text.replace(/\s+/g, ' ').trim().slice(0, 200), detail, box });
  };

  const rtl = arg.lang === 'ar' || arg.lang === 'ur';
  const dialogs = [...document.querySelectorAll('[aria-modal="true"]')];
  const root: Element =
    arg.dialogOnly && dialogs.length ? dialogs[dialogs.length - 1]! : document.body;
  const visible = (el: Element) => {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  // A one-line text with "…" that is less than a pixel too wide: scrollWidth and clientWidth are whole pixels and miss it,
  // but the browser still cuts it (Batch 1, 14 Dec 2026: "USD 1,740.…" in Arabic).
  const subPixelCut = (el: HTMLElement, cs: CSSStyleDeclaration) => {
    if (cs.textOverflow !== 'ellipsis' || !/^(nowrap|pre)$/.test(cs.whiteSpace)) return false; // one line only
    const range = document.createRange();
    range.selectNodeContents(el);
    const room =
      el.getBoundingClientRect().width -
      parseFloat(cs.paddingLeft) -
      parseFloat(cs.paddingRight) -
      parseFloat(cs.borderLeftWidth) -
      parseFloat(cs.borderRightWidth);
    return range.getBoundingClientRect().width > room + 0.01;
  };
  const scrollsX = (el: Element) => /(auto|scroll)/.test(getComputedStyle(el).overflowX);
  const inScroller = (el: Element) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement)
      if (scrollsX(a)) return true;
    return false;
  };

  // Page-wide checks.
  if (!arg.dialogOnly) {
    if (rtl && document.documentElement.dir !== 'rtl')
      add('direction', null, `page direction is "${document.documentElement.dir || 'ltr'}"`);
    if (!rtl && document.documentElement.dir === 'rtl')
      add('direction', null, 'page is right-to-left in a left-to-right language');
    const sw = document.scrollingElement?.scrollWidth ?? 0;
    if (sw > innerWidth + 1)
      add('page-wider', null, `page is ${sw}px wide on a ${innerWidth}px screen`);
  }

  // Every element that holds text directly, and the tight box of each text run.
  const textEls = new Set<HTMLElement>();
  const runs: { el: HTMLElement; node: Text; rect: DOMRect }[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    if (!n.nodeValue?.trim()) continue;
    const el = n.parentElement;
    if (!el || el.closest('script, style, noscript, [data-audit-skip]')) continue;
    if (!arg.dialogOnly && dialogs.length === 0 && el.closest('[aria-hidden="true"]')) continue;
    if (!visible(el)) continue;
    textEls.add(el);
    const range = document.createRange();
    range.selectNodeContents(n);
    const rect = range.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) runs.push({ el, node: n, rect });
  }

  const MONTHS =
    /\b(January|February|March|April|June|July|August|September|October|November|December|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b|\b(Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.? \d|\b\d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\b/;
  for (const el of textEls) {
    const text = (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const cs = getComputedStyle(el);

    if (/^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/.test(text) && sets.keys.has(text))
      add('raw-key', el, text);
    if (/\{\{\s*\w+\s*\}\}/.test(text)) add('placeholder', el, text);
    if (arg.lang !== 'en' && sets.english.has(text) && !sets.own.has(text))
      add('english', el, text);
    if (['ar', 'ur', 'hi'].includes(arg.lang)) {
      const latinWords = text.match(/[A-Za-z]{2,}/g) ?? [];
      const letters = (text.match(/\p{L}/gu) ?? []).length;
      const latin = (text.match(/[A-Za-z]/g) ?? []).length;
      if (
        latinWords.length >= 4 &&
        latin / Math.max(letters, 1) > 0.6 &&
        !/@|https?:|www\./.test(text)
      )
        add('english-words', el, text);
    }
    if (arg.lang !== 'en' && MONTHS.test(text))
      add('date-format', el, text, 'English month or day name');
    if (arg.currency !== 'AED' && /\bAED\b|د\.إ/.test(text))
      add('currency', el, text, `AED on a ${arg.currency} salon`);
    if (/[�□▯]/.test(text)) add('tofu', el, text, 'replacement or empty-box character');
    if (/[ऀ-ॿ]/.test(text) && !/devanagari/i.test(cs.fontFamily))
      add('font', el, text, `Hindi text in "${cs.fontFamily.slice(0, 60)}"`);
    if (rtl && /[؀-ۿ]/.test(text) && cs.direction === 'ltr' && !el.closest('input, textarea'))
      add('direction', el, text, 'Arabic-script text laid out left to right');

    // Cut off: the text is longer than its own box (ellipsis or a line limit) …
    const overX =
      el.clientWidth > 0 &&
      (/(hidden|clip)/.test(cs.overflowX) || cs.textOverflow === 'ellipsis') &&
      (el.scrollWidth - el.clientWidth > 1 || subPixelCut(el, cs));
    const overY =
      el.scrollHeight - el.clientHeight > 2 &&
      el.clientHeight > 0 &&
      /(hidden|clip)/.test(cs.overflowY);
    if (overX || overY) {
      const inButton = Boolean(
        el.closest('[role="button"], [role="tab"], button, [role="heading"], h1, h2, h3'),
      );
      add(
        'cut-off',
        el,
        text,
        `${overX ? 'cut at the side' : 'cut at the bottom'}${inButton ? ' (button or title)' : ''}`,
      );
    } else {
      // … or a box around it hides part of it.
      const r = el.getBoundingClientRect();
      for (
        let a = el.parentElement, depth = 0;
        a && depth < 8 && a !== document.body;
        a = a.parentElement, depth += 1
      ) {
        const acs = getComputedStyle(a);
        if (
          !/(hidden|clip)/.test(acs.overflowX + acs.overflowY) ||
          /(auto|scroll)/.test(acs.overflowX + acs.overflowY)
        )
          continue;
        const ar = a.getBoundingClientRect();
        if (ar.width < 8 || ar.height < 8) continue;
        const hidden = Math.max(
          ar.left - r.left,
          r.right - ar.right,
          ar.top - r.top,
          r.bottom - ar.bottom,
        );
        if (hidden > 3) {
          add('clipped', el, text, `about ${Math.round(hidden)}px hidden by its box`);
          break;
        }
      }
    }
    const r = el.getBoundingClientRect();
    if ((r.right > innerWidth + 1 || r.left < -1) && !inScroller(el))
      add(
        'off-screen',
        el,
        text,
        `reaches ${Math.round(r.left)}…${Math.round(r.right)}px on a ${innerWidth}px screen`,
      );

    // Placeholders inside fields.
  }
  for (const input of root.querySelectorAll('input[placeholder], textarea[placeholder]')) {
    const ph = (input.getAttribute('placeholder') ?? '').trim();
    if (!ph || !visible(input)) continue;
    if (arg.lang !== 'en' && sets.english.has(ph) && !sets.own.has(ph))
      add('english', input, ph, 'typing hint');
    const ctx = document.createElement('canvas').getContext('2d');
    if (ctx) {
      const cs = getComputedStyle(input);
      ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
      const room = input.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (input.tagName === 'INPUT' && ctx.measureText(ph).width > room + 2)
        add('cut-off', input, ph, 'typing hint longer than the field');
    }
  }

  // Overlapping text: two runs drawn on top of each other.
  for (let i = 0; i < runs.length; i += 1) {
    for (let j = i + 1; j < runs.length; j += 1) {
      const a = runs[i]!;
      const b = runs[j]!;
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const x = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const y = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (x <= 0 || y <= 0) continue;
      const area = x * y;
      const smaller = Math.min(a.rect.width * a.rect.height, b.rect.width * b.rect.height);
      if (area > 24 && area > 0.25 * smaller)
        add(
          'overlap',
          a.el,
          `${a.node.nodeValue!.trim()} ⟷ ${b.node.nodeValue!.trim()}`.slice(0, 200),
        );
    }
  }

  // Right to left: a phone number's digit groups must still read left to right.
  if (rtl) {
    for (const { el, node } of runs) {
      const value = node.nodeValue!;
      for (const m of value.matchAll(/\+?\d{1,4}(?:[ -]\d{2,4}){2,}/g)) {
        const xs: number[] = [];
        let at = m.index!;
        for (const group of m[0].split(/[ -]/)) {
          const start = value.indexOf(group, at);
          const range = document.createRange();
          range.setStart(node, start);
          range.setEnd(node, start + group.length);
          xs.push(range.getBoundingClientRect().left);
          at = start + group.length;
        }
        if (xs.some((x, i) => i > 0 && x < xs[i - 1]!))
          add('bidi-order', el, m[0], 'phone number groups shown in reverse order');
      }
    }
  }
  return out;
}
