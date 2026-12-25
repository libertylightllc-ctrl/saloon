import type { BookingService } from './api';
import { knownPet, namesReady, newPet, onlinePrice, timesReady } from './petApi';

const bath: BookingService = {
  id: 'b', category_id: 'c', name: 'Bath', price_minor: 8_000, duration_min: 45,
  sizes: [{ size: 'large', price_minor: 12_000, duration_min: 70 }],
  coats: [{ coat: 'double', extra_minor: 2_000, extra_min: 15 }],
};

it('shows the price and minutes of the pet’s size and coat', () => {
  expect(onlinePrice(bath, { size: 'large', coat: 'double' })).toEqual({ price: 14_000, minutes: 85 });
  expect(onlinePrice(bath, { size: 'small', coat: null })).toEqual({ price: 8_000, minutes: 45 });
});

it('at home: the size’s price there, else the size’s at the salon, else the service’s at home (Release 6B)', () => {
  const home = { ...bath, home_price_minor: 10_000, home_duration_min: 60 };
  expect(onlinePrice(home, { size: 'small', coat: 'double' }, 'home')).toEqual({ price: 12_000, minutes: 75 });
  expect(onlinePrice(home, { size: 'large', coat: null }, 'home')).toEqual({ price: 12_000, minutes: 70 });
  const sizes = [{ ...bath.sizes![0]!, home_price_minor: 15_000, home_duration_min: 90 }];
  expect(onlinePrice({ ...home, sizes }, { size: 'large', coat: null }, 'home')).toEqual({ price: 15_000, minutes: 90 });
  expect(onlinePrice({ ...home, sizes }, { size: 'large', coat: null })).toEqual({ price: 12_000, minutes: 70 });
});

it('a dog needs its size before the times, a cat does not; the name comes last', () => {
  const dog = { ...newPet('1'), serviceIds: ['b'] };
  expect(timesReady([dog])).toBe(false);
  expect(timesReady([{ ...dog, size: 'large' }])).toBe(true);
  expect(timesReady([{ ...dog, kind: 'cat' }])).toBe(true);
  expect(timesReady([{ ...dog, size: 'large' }, newPet('2')])).toBe(false);
  expect(namesReady([dog])).toBe(false);
  expect(namesReady([knownPet({ id: 'x', name: 'Rex', kind: 'dog', breed: null, size: 'small', coat: null })])).toBe(true);
});
