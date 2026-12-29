import type { Minor } from '@/lib/money';

/**
 * The amounts offered beside "Cash Received": exactly what is due, then the next round amounts a customer is likely to
 * hand over (190 → 200, 500). Works in any currency: the steps are 1, 2 and 5 with zeros, none smaller than a
 * twentieth of the bill.
 */
export function cashQuick(due: Minor, decimals: number): Minor[] {
  if (due <= 0) return [];
  const unit = 10 ** decimals;
  const out = [due];
  for (let zeros = 1; out.length < 4 && zeros <= 1e12; zeros *= 10)
    for (const n of [1, 2, 5]) {
      const step = n * zeros * unit;
      if (step * 20 < due) continue;
      const amount = Math.ceil(due / step) * step;
      if (out.length < 4 && !out.includes(amount)) out.push(amount);
    }
  return out.sort((a, b) => a - b);
}
