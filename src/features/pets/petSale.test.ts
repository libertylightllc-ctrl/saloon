import type { Service } from '@/features/catalog/api';
import type { Appointment } from '@/features/queue/api';
import type { BasketLine } from '@/features/sale/basket';
import { salePayload } from '@/features/sale/benefitLines';
import { prepaidLeft, usesFor, type BenefitsNow } from '@/features/sale/benefitUses';

import { lineTitle } from '@/features/sale/basket';

import { groomerMissing, servicesFor, visitLines } from './petSale';

const visit = (id: string, name: string, size: string, price: number) =>
  ({
    id, pet_id: `p-${id}`, pet_size: size, pet_coat: 'short', pets: { name },
    appointment_services: [{ id: `l-${id}`, service_id: 'bath', name_snapshot: 'Bath', price_minor: price, duration_min: 45 }],
  }) as unknown as Appointment;

it('two pets with the same service are two lines, each with its own booking', () => {
  const lines = visitLines([visit('a1', 'Rex', 'large', 12_000), visit('a2', 'Luna', 'small', 8_000)]);
  expect(lines.map((l) => [l.key, l.unitPriceMinor])).toEqual([['a1:bath', 12_000], ['a2:bath', 8_000]]);
  expect(salePayload(lines)).toEqual([
    { kind: 'service', service_id: 'bath', qty: 1, booked: true, appointment_id: 'a1' },
    { kind: 'service', service_id: 'bath', qty: 1, booked: true, appointment_id: 'a2' },
  ]);
});

it('without a booking the line says which pet, or which size', () => {
  const line = { key: 'x', kind: 'service' as const, serviceId: 'bath', name: 'Bath', unitPriceMinor: 1, qty: 1 };
  const pet = { key: 'p1', name: 'Rex', petId: 'p1', size: 'large' as const, coat: 'long' as const, appointmentId: null };
  expect(salePayload([{ ...line, pet }])[0]).toMatchObject({ pet_id: 'p1', pet_size: 'large', pet_coat: 'long' });
  expect(salePayload([{ ...line, pet: { ...pet, petId: null, coat: null } }])[0]).toEqual({ kind: 'service', service_id: 'bath', qty: 1, pet_size: 'large' });
  // Every other salon sends exactly what it sent before.
  expect(salePayload([line])[0]).toEqual({ kind: 'service', service_id: 'bath', qty: 1 });
});

it('the grid shows the pet’s price and time', () => {
  const bath = { id: 'bath', price_minor: 7_000, duration_min: 30, size_prices: [{ size: 'large', price_minor: 12_000, duration_min: 60 }], coat_extras: [] } as unknown as Service;
  const large = { key: 'p', name: null, petId: null, size: 'large' as const, coat: null, appointmentId: null };
  expect(servicesFor([bath], large)[0]).toMatchObject({ price_minor: 12_000, duration_min: 60 });
  expect(servicesFor([bath], null)[0]).toMatchObject({ price_minor: 7_000, duration_min: 30 });
});

it('checkout asks who groomed when a service has nobody, never for products alone', () => {
  const line = (over: object) => ({ key: 'x', kind: 'service', serviceId: 'bath', name: 'Bath', unitPriceMinor: 1, qty: 1, ...over }) as unknown as BasketLine;
  const pet = { key: 'p1', name: 'Rex', petId: 'p1', size: null, coat: null, appointmentId: 'a1' };
  expect(groomerMissing([line({})], null, false)).toBe(true);
  expect(groomerMissing([line({})], 'e1', false)).toBe(false);
  expect(groomerMissing([line({ kind: 'product' })], null, false)).toBe(false);
  expect(groomerMissing([], null, false)).toBe(false);
  // Paid together: each booking's own groomer counts, and one without still asks.
  expect(groomerMissing([line({ pet: { ...pet, groomerId: 'e1' } })], null, true)).toBe(false);
  expect(groomerMissing([line({ pet: { ...pet, groomerId: 'e1' } }), line({ pet: { ...pet, groomerId: null } })], null, true)).toBe(true);
});

it('a package for small pets is offered for a small pet only', () => {
  const benefits = {
    packages: [{ id: 'k', name: '5 Baths', valid_until: null, shared: false, items: [{ id: 'i', service_id: 'bath', name: 'Bath', sessions: 5, left: 4, sizes: ['small'] }] }],
    memberships: [],
  } as unknown as BenefitsNow;
  const [large, small] = visitLines([visit('a1', 'Rex', 'large', 12_000), visit('a2', 'Luna', 'small', 8_000)]);
  const say = ((k: string) => k) as never;
  expect(usesFor(large!, benefits, [large!, small!], say)).toHaveLength(0);
  expect(usesFor(small!, benefits, [large!, small!], say)).toHaveLength(1);
  expect(prepaidLeft('bath', benefits, [], large!.pet)).toBeNull();
  expect(prepaidLeft('bath', benefits, [], small!.pet)).toBe(4);
  expect(prepaidLeft('bath', benefits, [])).toBeNull();
});

describe('a group of guests at the till (Release 7 A-2)', () => {
  const guest = (id: string, name: string, employee_id: string) =>
    ({
      id, group_id: 'g', pet_id: null, pet_size: null, customer_name: name, employee_id,
      appointment_services: [{ id: `l-${id}`, service_id: 'cut', name_snapshot: 'Haircut', price_minor: 5_000, duration_min: 30 }],
    }) as unknown as Appointment;

  it('one bill: each line names its guest and keeps the person of its own booking', () => {
    const lines = visitLines([guest('a1', 'Sara', 'sami'), guest('a2', 'Noor', 'tariq')]);
    expect(lines.map(lineTitle)).toEqual(['Sara: Haircut', 'Noor: Haircut']);
    expect(salePayload(lines)).toEqual([
      { kind: 'service', service_id: 'cut', qty: 1, booked: true, appointment_id: 'a1', employee_id: 'sami' },
      { kind: 'service', service_id: 'cut', qty: 1, booked: true, appointment_id: 'a2', employee_id: 'tariq' },
    ]);
  });
  it('a bill of their own: the person chosen at checkout counts', () => {
    expect(salePayload(visitLines([guest('a2', 'Noor', 'tariq')]))).toEqual([{ kind: 'service', service_id: 'cut', qty: 1, booked: true, appointment_id: 'a2' }]);
  });
});
