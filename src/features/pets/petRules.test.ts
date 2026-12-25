import { DEFAULT_PET_SETTINGS as D, gramsOf, limitsOk, sizeFor, vaccinationState, weightIn } from './petRules';

const v = (name: string, expires_on: string) => ({ id: name + expires_on, name, given_on: null, expires_on });
const need = { ...D, required_dog: ['Rabies'], required_cat: [], vaccination_block: true };

describe('pet sizes and weights', () => {
  it('the last gram of a size still belongs to it, as in the database', () => {
    expect([10_000, 10_001, 25_000, 25_001, 40_000, 40_001].map((g) => sizeFor(g, D))).toEqual([
      'small', 'medium', 'medium', 'large', 'large', 'giant',
    ]);
    expect(sizeFor(null, D)).toBeNull();
  });

  it('reads kilos and pounds, with a comma or a point, and refuses what the database would', () => {
    expect(gramsOf('7.5', 'kg')).toBe(7500);
    expect(gramsOf('7,5', 'kg')).toBe(7500);
    expect(gramsOf('10', 'lb')).toBe(4536);
    expect(gramsOf('', 'kg')).toBeNull();
    expect([gramsOf('0', 'kg'), gramsOf('201', 'kg'), gramsOf('abc', 'kg')]).toEqual([undefined, undefined, undefined]);
    expect([weightIn(7500, 'kg'), weightIn(4536, 'lb')]).toEqual(['7.5', '10']);
  });
});

describe('vaccinations on a day', () => {
  const dog = (...vaccinations: ReturnType<typeof v>[]) => ({ kind: 'dog' as const, vaccinations });

  it('is good through its last day and expired the day after', () => {
    expect(vaccinationState(dog(v('Rabies', '2026-12-23')), need, '2026-12-23')).toEqual({ missing: [], expired: [], stop: false });
    expect(vaccinationState(dog(v('Rabies', '2026-12-23')), need, '2026-12-24')).toEqual({ missing: [], expired: ['Rabies'], stop: true });
  });

  it('the newest date counts, however the name was typed', () => {
    const s = vaccinationState(dog(v('Rabies', '2025-01-01'), v(' rabies ', '2027-01-01')), need, '2026-12-23');
    expect(s).toEqual({ missing: [], expired: [], stop: false });
  });

  it('a missing required one stops only when the owner turned blocking on; an extra expired one never stops', () => {
    expect(vaccinationState(dog(), need, '2026-12-23')).toEqual({ missing: ['Rabies'], expired: [], stop: true });
    expect(vaccinationState(dog(), { ...need, vaccination_block: false }, '2026-12-23').stop).toBe(false);
    const extra = dog(v('Rabies', '2027-01-01'), v('Bordetella', '2026-01-01'));
    expect(vaccinationState(extra, need, '2026-12-23')).toEqual({ missing: [], expired: ['Bordetella'], stop: false });
  });

  it('a salon that chose nothing yet asks for the usual ones: a pet with none of them is flagged, not stopped', () => {
    expect(vaccinationState(dog(), D, '2026-12-23')).toEqual({ missing: ['Bordetella', 'DHPP', 'Rabies'], expired: [], stop: false });
    expect(vaccinationState({ kind: 'cat', vaccinations: [] }, D, '2026-12-23').missing).toEqual(['FVRCP', 'Rabies']);
  });

  it('a dog\'s required ones are not asked of a cat', () => {
    expect(vaccinationState({ kind: 'cat', vaccinations: [] }, need, '2026-12-23')).toEqual({ missing: [], expired: [], stop: false });
  });
});

it('each size limit must be heavier than the one before', () => {
  expect(limitsOk(D)).toBe(true);
  expect(limitsOk({ ...D, medium_max_g: 10_000 })).toBe(false);
  expect(limitsOk({ ...D, small_max_g: 400 })).toBe(false);
  expect(limitsOk({ ...D, large_max_g: 200_001 })).toBe(false);
});
