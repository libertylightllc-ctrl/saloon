/** Home Service (Release 4): the sums and rules the screens share with the database (migrations 192 to 195). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { MAP_VERSION } from '@/config/map';

import { addressFormat, addressText, cleanLines, missingFields } from './address';
import { areaInput, newArea, radiusMetres } from './areaDraft';
import {
  areaFor,
  circlePoints,
  distanceM,
  feeFor,
  insideShape,
  shownDistance,
  usesMiles,
} from './geo';
import { homeQuote, minutesAt, priceAt, servicesAt } from './homeBooking';
import { directionsUrl } from './links';
import { areasData, boundsOf, drawingData } from './map/shapes';
import { nextStep } from './visitSteps';

const SALON = { lat: 25.1, lng: 55.2 };
/** Six kilometres north of the salon. */
const SIX_KM = { lat: 25.1 + 6000 / 111_194.93, lng: 55.2 };
const circle = (name: string, km: number, extra = {}) => ({
  name,
  shape: 'radius',
  radius_m: km * 1000,
  points: null,
  fee_kind: 'per_km',
  fee_minor: 300,
  min_order_minor: 0,
  active: true,
  ...extra,
});

describe('distance and fee', () => {
  it('charges the plan’s example: 6 km at AED 3 a km is AED 18', () => {
    const metres = distanceM(SALON, SIX_KM);
    expect(metres).toBe(6000);
    expect(feeFor('per_km', 300, metres)).toBe(1800);
  });

  it('counts to one decimal of a km or a mile, as it is shown', () => {
    expect(shownDistance(6049, false)).toEqual({ n: '6.0', unit: 'km' });
    expect(feeFor('per_km', 300, 6049)).toBe(1800);
    expect(feeFor('per_km', 300, 6050)).toBe(1830);
    expect(shownDistance(8047, true)).toEqual({ n: '5.0', unit: 'miles' });
    expect(feeFor('per_mile', 250, 8047)).toBe(1250);
    expect(feeFor('fixed', 2500, 99_999)).toBe(2500);
    expect(['US', 'GB', 'AE', 'BR'].map(usesMiles)).toEqual([true, true, false, false]);
  });

  it('takes the lower fee where two areas overlap, and none outside', () => {
    const near = circle('Near', 10);
    const flat = circle('City', 10, { fee_kind: 'fixed', fee_minor: 1500 });
    expect(areaFor(SALON, [near, flat], SIX_KM)).toMatchObject({
      area: { name: 'City' },
      fee: 1500,
    });
    expect(areaFor(SALON, [circle('Small', 5)], SIX_KM)).toBeNull();
  });

  it('knows what is inside a drawn shape, its edge too', () => {
    const square: [number, number][] = [
      [0, 0],
      [0, 10],
      [10, 10],
      [10, 0],
    ];
    expect(insideShape(square, { lat: 5, lng: 5 })).toBe(true);
    expect(insideShape(square, { lat: 0, lng: 5 })).toBe(true);
    expect(insideShape(square, { lat: 11, lng: 5 })).toBe(false);
  });
});

describe('booking by the salon', () => {
  const quote = (o: Partial<Parameters<typeof homeQuote>[0]> = {}) =>
    homeQuote({
      salon: SALON,
      areas: [circle('Near', 10)],
      pin: SIX_KM,
      prices: [10_000],
      typed: null,
      ...o,
    });

  it('works the fee out, or waits for a typed one', () => {
    expect(quote()).toMatchObject({ distance: 6000, area: 'Near', fee: 1800, below: null });
    expect(quote({ pin: null })).toMatchObject({ distance: null, fee: null });
    expect(quote({ areas: [] })).toMatchObject({ distance: 6000, area: null, fee: null });
    expect(quote({ areas: [], typed: 0 }).fee).toBe(0);
    expect(quote({ areas: [circle('Near', 10, { active: false })] }).fee).toBeNull();
  });

  it('says when the order is too small, unless the fee is typed', () => {
    const areas = [circle('Near', 10, { min_order_minor: 15_000 })];
    expect(quote({ areas }).below).toBe(15_000);
    expect(quote({ areas, typed: 2000 })).toMatchObject({ fee: 2000, below: null });
  });

  it('offers a place’s services at the price and minutes they have there', () => {
    const s = {
      place: 'both' as const,
      price_minor: 8000,
      duration_min: 30,
      home_price_minor: 10_000,
      home_duration_min: null,
    };
    expect([priceAt(s, 'salon'), priceAt(s, 'home'), minutesAt(s, 'home')]).toEqual([
      8000, 10_000, 30,
    ]);
    const all = [
      { place: 'salon' as const },
      { place: 'home' as const },
      { place: 'both' as const },
    ];
    expect(servicesAt(all, 'home').map((x) => x.place)).toEqual(['home', 'both']);
  });
});

describe('addresses', () => {
  it.each([
    [
      'AE',
      { building: 'Marina Tower', flat: '1204', street: 'Al Marsa', area: 'Marina', city: 'Dubai' },
      'Marina Tower, 1204, Al Marsa, Marina, Dubai',
    ],
    [
      'SA',
      { building: '7', street: 'King Fahd', district: 'Olaya', city: 'Riyadh', postcode: '12211' },
      '7, King Fahd, Olaya, Riyadh, 12211',
    ],
    [
      'IN',
      { flat: '4B', street: 'MG Road', landmark: 'City Mall', city: 'Pune', postcode: '411001' },
      '4B, MG Road, City Mall, Pune, 411001',
    ],
    [
      'GB',
      { street: '10 High Street', city: 'Leeds', postcode: 'ls1 4ab' },
      '10 High Street, Leeds, LS1 4AB',
    ],
    [
      'US',
      { street: '214 Main St', city: 'Austin', state: 'TX', postcode: '78701' },
      '214 Main St, Austin, TX, 78701',
    ],
    [
      'BR',
      {
        street: 'Rua Azul',
        number: '50',
        district: 'Centro',
        city: 'Recife',
        state: 'PE',
        postcode: '50010-000',
      },
      'Rua Azul, 50, Centro, Recife, PE, 50010-000',
    ],
    [
      'ES',
      { street: 'Calle Mayor', number: '3', flat: '2º B', postcode: '28013', city: 'Madrid' },
      'Calle Mayor, 3, 2º B, 28013, Madrid',
    ],
    [
      'ID',
      { street: 'Jl. Melati', number: '8', district: 'Menteng', city: 'Jakarta' },
      'Jl. Melati, 8, Menteng, Jakarta',
    ],
  ])('%s: its own fields, on one line in its order', (country, lines, text) => {
    expect(missingFields(country, lines)).toEqual([]);
    expect(missingFields(country, {}).length).toBeGreaterThan(1);
    expect(addressText({ country_code: country, lines: cleanLines(country, lines) })).toBe(text);
  });

  it('has a short form for every other country, and says nothing for an empty address', () => {
    expect(addressFormat('KE').map((x) => x.name)).toEqual([
      'street',
      'flat',
      'area',
      'city',
      'postcode',
    ]);
    expect(addressText({ country_code: 'AE', lines: {} })).toBe('');
  });

  it('opens directions to the pin, else to the address', () => {
    const address = { country_code: 'GB', lines: { street: '10 High Street', city: 'Leeds' } };
    expect(directionsUrl('google', { ...SALON, address })).toBe(
      'https://www.google.com/maps/dir/?api=1&destination=25.1%2C55.2',
    );
    expect(directionsUrl('apple', { lat: null, lng: null, address })).toBe(
      'https://maps.apple.com/?daddr=10%20High%20Street%2C%20Leeds',
    );
    expect(directionsUrl('apple', { lat: null, lng: null, address: null })).toBeNull();
  });
});

describe('a service area being made', () => {
  it('reads a size in km or miles', () => {
    expect([
      radiusMetres('10', false),
      radiusMetres('7,5', false),
      radiusMetres('6', true),
    ]).toEqual([10_000, 7500, 9656]);
    expect([
      radiusMetres('', false),
      radiusMetres('0', false),
      radiusMetres('201', false),
      radiusMetres('x', false),
    ]).toEqual([null, null, null, null]);
  });

  it('is saved only when it has a name, a fee and a shape', () => {
    const d = { ...newArea(false), name: ' Near ', fee_minor: 1500 };
    expect(areaInput(d, false)).toMatchObject({
      name: 'Near',
      radius_m: 10_000,
      points: null,
      min_order_minor: 0,
    });
    expect(areaInput({ ...d, name: '' }, false)).toBeNull();
    expect(areaInput({ ...d, fee_minor: null }, false)).toBeNull();
    expect(
      areaInput(
        {
          ...d,
          shape: 'drawn',
          points: [
            [1, 1],
            [2, 2],
          ],
        },
        false,
      ),
    ).toBeNull();
  });
});

describe('the map', () => {
  it('is the version in package.json, so the address of its files changes with it', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '../../../package.json'), 'utf8')) as {
      dependencies: Record<string, string>;
    };
    expect(pkg.dependencies['maplibre-gl']).toBe(MAP_VERSION);
  });

  it('draws closed outlines and a box around them', () => {
    const ring = circlePoints(SALON, 5000);
    expect(ring[0]).toEqual(ring[ring.length - 1]);
    expect(areasData([circle('Near', 5)], null).features).toEqual([]);
    expect(areasData([circle('Near', 5)], SALON).features).toHaveLength(1);
    expect(
      drawingData([
        [1, 1],
        [2, 2],
        [3, 1],
      ]).features,
    ).toHaveLength(4);
    expect(
      boundsOf([
        [3, 1],
        [1, 2],
      ]),
    ).toEqual([
      [1, 1],
      [3, 2],
    ]);
  });
});

it('goes On My Way, Arrived, Done, then nothing', () => {
  const v = { on_my_way_at: null, done_at: null };
  expect(nextStep({ ...v, status: 'booked' })).toBe('on_my_way');
  expect(nextStep({ ...v, status: 'booked', on_my_way_at: 'x' })).toBe('arrived');
  expect(nextStep({ ...v, status: 'in_progress' })).toBe('done');
  expect(nextStep({ ...v, status: 'in_progress', done_at: 'x' })).toBeNull();
  expect(nextStep({ ...v, status: 'cancelled' })).toBeNull();
});
