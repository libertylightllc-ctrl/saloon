import { groomers, petPrice, petVisit } from './petBooking';

const bath = {
  price_minor: 8_000, duration_min: 45, buffer_min: 10,
  size_prices: [{ size: 'large', price_minor: 12_000, duration_min: 60 }],
  coat_extras: [{ coat: 'long', extra_minor: 2_000, extra_min: 15 }],
};
const nails = { price_minor: 3_000, duration_min: null, buffer_min: 0, size_prices: [], coat_extras: [] };

it('the size gives the price and time, the coat adds to them, and the usual ones apply without a size price', () => {
  expect(petPrice(bath, 'large', 'long')).toEqual({ price: 14_000, minutes: 75 });
  expect(petPrice(bath, 'small', 'short')).toEqual({ price: 8_000, minutes: 45 });
  expect(petPrice(bath, null, 'long')).toEqual({ price: 10_000, minutes: 60 });
});

it('a visit adds the cleaning time, and is never under five minutes', () => {
  expect(petVisit([bath, nails], 'large', null)).toEqual({ price: 15_000, minutes: 70 });
  expect(petVisit([nails], null, null)).toEqual({ price: 3_000, minutes: 5 });
});

it('one groomer for pets that follow each other, each their own side by side', () => {
  const d = (petId: string, employeeId: string | null) => ({ petId, employeeId, size: null, serviceIds: [] });
  expect(groomers([d('a', 'x'), d('b', null)], 'together', 'z')).toEqual(['x', null]);
  expect(groomers([d('a', 'x'), d('b', null)], 'after', 'z')).toEqual(['z', 'z']);
  expect(groomers([d('a', 'x')], 'together', 'z')).toEqual(['z']);
});
