/** The prices the full update brief expects (Phase 2), and what the price list's longer lengths save (Part 2.1). */
import { branchMonthly, lengthOffer, listPrice, peoplePerBranch, perDayUnder, priceText, salonMonthly } from './pricing';

const AED = { baseMinor: 5000, extraMinor: 1000, includedPeople: 4 };
const USD = { baseMinor: 1399, extraMinor: 299, includedPeople: 4 };

it('what a longer length saves: a share, or whole months free', () => {
  expect(lengthOffer(5000, 1, 5000)).toEqual({});
  expect(lengthOffer(5000, 6, 27000)).toEqual({ saveBps: 1000 });
  expect(lengthOffer(5000, 12, 50000)).toEqual({ freeMonths: 2 });
  // USD 75.55 for 6 months of USD 13.99: 9.995%, said as 10%.
  expect(lengthOffer(1399, 6, 7555)).toEqual({ saveBps: 1000 });
  expect(lengthOffer(1399, 12, 13990)).toEqual({ freeMonths: 2 });
  expect(lengthOffer(5000, 6, 30000)).toEqual({});
  expect(lengthOffer(5000, 6, 32000)).toEqual({});
});

it('a row of the list by currency and length', () => {
  const list = [
    { currency: 'AED', months: 6, branch_minor: 27000, login_minor: 5400 },
    { currency: 'USD', months: 6, branch_minor: 7555, login_minor: 1615 },
  ];
  expect(listPrice(list, 'USD', 6)?.branch_minor).toBe(7555);
  expect(listPrice(list, 'QAR', 6)).toBeUndefined();
});

it('"under … a day" stays true when the price goes up', () => {
  expect(perDayUnder(5000, 'AED')).toBe(200);
  expect(perDayUnder(1399, 'USD')).toBe(50);
  expect(perDayUnder(7000, 'AED')).toBe(234);
  expect(perDayUnder(6000, 'QAR')).toBe(200);
});

it('per branch, for up to 4 people, then each extra person', () => {
  expect(branchMonthly(4, AED)).toBe(5000);
  expect(branchMonthly(6, AED)).toBe(7000);
  expect(salonMonthly([5, 5], AED)).toBe(12000);
  expect(branchMonthly(6, USD)).toBe(1997);
  expect(salonMonthly([5, 5], USD)).toBe(3396);
});

it('the owner and an accountant count once, at the first branch', () => {
  const people = [{ branchOf: null }, { branchOf: null }, { branchOf: 'a' }, { branchOf: 'b' }, { branchOf: 'b' }];
  expect(peoplePerBranch(['a', 'b'], people)).toEqual([3, 2]);
});

it('whole amounts without ".00"', () => {
  expect(priceText(5000, 'AED')).toBe('AED 50');
  expect(priceText(27000, 'AED')).toBe('AED 270');
  expect(priceText(1399, 'USD')).toBe('USD 13.99');
  expect(priceText(13990, 'USD')).toBe('USD 139.90');
  expect(priceText(120000, 'AED')).toBe('AED 1,200');
});
