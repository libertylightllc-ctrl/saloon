import { ANYONE, whoInput } from './pair';
import { MOST_PETS, offsets, petPrice, petVisit, whoDoes, withPet } from './petBooking';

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
  expect(petVisit([bath, nails], 'large', null)).toEqual({ price: 15_000, minutes: 70, bath: null });
  expect(petVisit([nails], null, null)).toEqual({ price: 3_000, minutes: 5, bath: null });
});

it('the same people for pets that follow each other, each their own side by side', () => {
  const x = { ...ANYONE, employeeId: 'x' };
  const z = { ...ANYONE, employeeId: 'z' };
  const d = (petId: string, who = ANYONE) => ({ petId, who, size: null, serviceIds: [], addOnIds: [] });
  expect(whoDoes([d('a', x), d('b')], 'together', z)).toEqual([x, ANYONE]);
  expect(whoDoes([d('a', x), d('b')], 'after', z)).toEqual([z, z]);
  expect(whoDoes([d('a', x)], 'together', z)).toEqual([z]);
  expect(offsets([70, 45, 30], 'after')).toEqual([0, 70, 115]);
  expect(offsets([70, 45], 'together')).toEqual([0, 0]);
});

it('a shared service gives the bather their minutes; at home one person does it all, at the prices there', () => {
  const shared = { ...bath, bath_time_bps: 4000, home_price_minor: 15_000, home_duration_min: 50 };
  expect(petVisit([shared, nails], 'large', 'long').bath).toBe(30);
  expect(petVisit([shared], 'small', null, 'home')).toEqual({ price: 15_000, minutes: 60, bath: null });
  // A size with no price of its own at home keeps its price at the salon.
  expect(petPrice(shared, 'large', null, 'home')).toEqual({ price: 12_000, minutes: 60 });
  const own = { ...shared, size_prices: [{ size: 'large', price_minor: 12_000, duration_min: 60, home_price_minor: 18_000, home_duration_min: 75 }] };
  expect(petPrice(own, 'large', 'long', 'home')).toEqual({ price: 20_000, minutes: 90 });
});

it('the database is told of a bather or of one person only when the service is shared', () => {
  const who = { employeeId: 'g', batherId: 'b', onePerson: false };
  expect(whoInput(who, true)).toEqual({ employee_id: 'g', bather_id: 'b' });
  expect(whoInput(who, false)).toEqual({ employee_id: 'g' });
  expect(whoInput({ ...who, onePerson: true }, true)).toEqual({ employee_id: 'g', one_person: true });
  expect(whoInput(ANYONE, true)).toEqual({ employee_id: null });
});

it('a pet just added is chosen with its size; not twice, and not as the seventh', () => {
  const one = withPet([], 'a', 'small');
  expect(one).toEqual([{ petId: 'a', size: 'small', serviceIds: [], addOnIds: [], who: ANYONE }]);
  const working = [{ ...one[0]!, serviceIds: ['groom'] }];
  expect(withPet(working, 'a', 'large')).toBe(working);
  expect(withPet(working, 'b', null).map((d) => d.petId)).toEqual(['a', 'b']);
  const full = Array.from({ length: MOST_PETS }, (_, i) => ({ ...one[0]!, petId: String(i) }));
  expect(withPet(full, 'x', null)).toBe(full);
});
