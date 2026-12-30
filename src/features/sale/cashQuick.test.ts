import { cashQuick } from './cashQuick';

describe('the amounts beside Cash Received', () => {
  it('starts with exactly what is due, then round amounts', () => {
    expect(cashQuick(19_000, 2)).toEqual([19_000, 20_000, 50_000, 100_000]);
    expect(cashQuick(8_350, 2)).toEqual([8_350, 8_500, 9_000, 10_000]);
    expect(cashQuick(20_000, 2)[0]).toBe(20_000);
  });
  it('works for currencies without cents, with three decimals and with large amounts', () => {
    expect(cashQuick(1_250, 0)).toEqual([1_250, 1_300, 1_400, 1_500]);
    expect(cashQuick(12_500, 3)[1]).toBe(13_000);
    expect(cashQuick(15_300_000, 2).length).toBe(4);
  });
  it('is never less than what is due, never the same twice, and nothing for a free bill', () => {
    for (const due of [1, 99, 101, 4_999, 5_000, 123_456]) {
      const list = cashQuick(due, 2);
      expect(Math.min(...list)).toBe(due);
      expect(new Set(list).size).toBe(list.length);
    }
    expect(cashQuick(0, 2)).toEqual([]);
  });
});
