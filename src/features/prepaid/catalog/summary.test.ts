import { dropPart, packageSummary, percentSummary, savedPercent, visitsSummary } from './summary';

const LANGUAGES = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'] as const;
const locale = (lang: string) =>
  require(`../../../locales/${lang}.json`) as { prepaid: { form: Record<string, string> } };
const fill = (template: string, values: Record<string, string>) =>
  template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => values[k] ?? '');

describe('savedPercent', () => {
  it('rounds the saving to a whole percent', () => {
    expect(savedPercent(10_000, 8_000)).toBe(20);
    expect(savedPercent(30_000, 25_000)).toBe(17); // 16.67%
    expect(savedPercent(1_000, 995)).toBe(1); // 0.5% rounds up
  });

  it('shows no saving when the price is not lower, or saves less than 1%', () => {
    expect(savedPercent(10_000, 10_000)).toBeNull();
    expect(savedPercent(10_000, 12_000)).toBeNull();
    expect(savedPercent(10_000, 9_960)).toBeNull(); // 0.4%
    expect(savedPercent(0, 5_000)).toBeNull();
  });

  it('never says 100% while something is charged', () => {
    expect(savedPercent(1_000_000, 1)).toBe(99);
  });
});

describe('packageSummary', () => {
  it('adds the sessions at their normal prices and gives the price per session', () => {
    // 10 haircuts at AED 25 and 2 beard trims at AED 15, for AED 200.
    const s = packageSummary(
      [
        { sessions: 10, price_minor: 2_500 },
        { sessions: 2, price_minor: 1_500 },
      ],
      20_000,
    );
    expect(s).toEqual({ value: 28_000, price: 20_000, savedPercent: 29, each: 1_667 });
  });

  it('rounds the price per session to the minor unit', () => {
    expect(packageSummary([{ sessions: 3, price_minor: 1_000 }], 1_000)?.each).toBe(333);
    expect(packageSummary([{ sessions: 3, price_minor: 1_000 }], 2_000)?.each).toBe(667);
  });

  it('has no saving when the package costs as much or more', () => {
    expect(packageSummary([{ sessions: 4, price_minor: 2_500 }], 10_000)?.savedPercent).toBeNull();
    expect(packageSummary([{ sessions: 4, price_minor: 2_500 }], 12_000)?.savedPercent).toBeNull();
  });

  it('waits for a session and a price', () => {
    expect(packageSummary([], 10_000)).toBeNull();
    expect(packageSummary([{ sessions: 0, price_minor: 2_500 }], 10_000)).toBeNull();
    expect(packageSummary([{ sessions: 10, price_minor: 2_500 }], 0)).toBeNull();
  });
});

describe('visitsSummary and percentSummary', () => {
  it('values the month at the first service and compares it with the monthly price', () => {
    expect(visitsSummary(4, 6_000, 20_000)).toEqual({
      count: 4,
      each: 6_000,
      value: 24_000,
      savedPercent: 17,
    });
    expect(visitsSummary(4, 5_000, 20_000)?.savedPercent).toBeNull();
    expect(visitsSummary(null, 5_000, 20_000)).toBeNull();
    expect(visitsSummary(4, null, 20_000)).toBeNull();
    expect(visitsSummary(4, 5_000, 0)).toBeNull();
  });

  it('gives what a service costs with the % off, in minor units', () => {
    expect(percentSummary(8_000, 2_000)).toEqual({ price: 8_000, amount: 6_400 });
    expect(percentSummary(2_500, 1_250)).toEqual({ price: 2_500, amount: 2_187 }); // 312.5 off rounds to 313
    expect(percentSummary(8_000, 0)).toBeNull();
    expect(percentSummary(null, 2_000)).toBeNull();
  });
});

describe('dropPart', () => {
  const MARK = '⁂';

  it('takes out the part holding the marker with its separator', () => {
    expect(dropPart(`a 1 · b 2 · saves ${MARK} · d 4`, MARK)).toBe('a 1 · b 2 · d 4');
    expect(dropPart(`4 visits; normal 10; saves ${MARK}`, MARK)).toBe('4 visits; normal 10');
    expect(dropPart(`saves ${MARK} · b 2`, MARK)).toBe('b 2');
    expect(dropPart('no marker · here', MARK)).toBe('no marker · here');
    expect(dropPart(MARK, MARK)).toBe('');
  });

  it.each(LANGUAGES)('leaves out only the saving in the %s summaries', (lang) => {
    const form = locale(lang).prepaid.form;
    const values = { value: 'V1', price: 'P1', percent: MARK, each: 'E1', count: '4' };
    for (const key of ['summaryPackage', 'summaryVisits'] as const) {
      const shown = dropPart(fill(form[key]!, values), MARK);
      expect(shown).not.toContain(MARK);
      expect(shown).toContain('V1');
      expect(shown).toContain('E1');
      if (key === 'summaryPackage') expect(shown).toContain('P1');
      // One part fewer than the full sentence.
      expect(shown.split(/[·;؛]/).length).toBe(fill(form[key]!, values).split(/[·;؛]/).length - 1);
    }
  });
});
