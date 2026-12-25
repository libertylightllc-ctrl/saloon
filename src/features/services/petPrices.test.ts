import { halfFilled, lowestPrice, petPricesInput, petPricesOf } from './petPrices';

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

it('the list says "From" with the lowest size price, and a plain price when every pet pays the same', () => {
  expect(lowestPrice({ price_minor: 10_000, ...saved, size_prices: saved.size_prices.slice(0, 1), coat_extras: [] })).toEqual({ price: 10_000, from: true });
  const all = (['small', 'medium', 'large', 'giant'] as const).map((size, i) => ({ size, price_minor: 8_000 + i * 2_000, duration_min: 45 }));
  expect(lowestPrice({ price_minor: 15_000, size_prices: all, coat_extras: [] })).toEqual({ price: 8_000, from: true });
  expect(lowestPrice({ price_minor: 3_000, size_prices: [], coat_extras: [] })).toEqual({ price: 3_000, from: false });
});

it('a size needs its price and its minutes', () => {
  const v = petPricesOf(saved);
  expect(halfFilled(v)).toEqual([]);
  v.sizes.medium.price_minor = 9_000;
  v.sizes.giant.duration_min = 90;
  expect(halfFilled(v)).toEqual(['medium', 'giant']);
});
