import { halfFilled, petPricesInput, petPricesOf } from './petPrices';

const saved = {
  size_prices: [{ size: 'large', price_minor: 12_000, duration_min: 60 }, { size: 'small', price_minor: 0, duration_min: 30 }],
  coat_extras: [{ coat: 'long', extra_minor: 2_000, extra_min: 15 }],
};

it('what was saved comes back the same, a free size included', () => {
  expect(petPricesInput(petPricesOf(saved))).toEqual({
    sizes: [{ size: 'small', price_minor: 0, duration_min: 30 }, { size: 'large', price_minor: 12_000, duration_min: 60 }],
    coats: [{ coat: 'long', extra_minor: 2_000, extra_min: 15 }],
  });
  expect(petPricesInput(petPricesOf(undefined))).toEqual({ sizes: [], coats: [] });
});

it('a size needs its price and its minutes', () => {
  const v = petPricesOf(saved);
  expect(halfFilled(v)).toEqual([]);
  v.sizes.medium.price_minor = 9_000;
  v.sizes.giant.duration_min = 90;
  expect(halfFilled(v)).toEqual(['medium', 'giant']);
});
