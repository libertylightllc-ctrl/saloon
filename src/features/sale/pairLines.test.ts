import type { Service } from '@/features/catalog/api';
import type { SalePet } from '@/features/pets/petSale';

import type { BasketLine } from './basket';
import { linePayload } from './benefitLines';
import { groomerAsked, halfTip, isPair, pairGroups, tipChoice, tipInput, tipPairs } from './pairLines';

const services = [{ id: 'full', bath_price_bps: 4000 }, { id: 'nails', bath_price_bps: null }] as unknown as Service[];
const pet = (key: string, more: Partial<SalePet> = {}): SalePet => ({ key, name: key, petId: key, size: 'small', coat: null, appointmentId: key, groomerId: 'noura', batherId: 'sami', ...more });
const line = (p: SalePet, serviceId = 'full', more: Partial<BasketLine> = {}): BasketLine => ({ key: `${p.key}:${serviceId}`, kind: 'service', serviceId, name: serviceId, unitPriceMinor: 20_000, qty: 1, booked: true, pet: p, ...more });
const desk = { services, employeeId: 'noura', together: false, staff: false };

describe('who did which part', () => {
  it("takes the booking's two people; a service without a bath part has one", () => {
    const groups = pairGroups([line(pet('milo')), line(pet('milo'), 'nails')], desk);
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ batherId: 'sami', groomerId: 'noura', asks: false, lines: [{ name: 'full', bps: 4000, usual: 4000 }] });
    expect(isPair(groups[0]!)).toBe(true);
    expect(pairGroups([line(pet('milo'), 'nails')], desk)).toEqual([]);
  });
  it('asks who groomed when only the bather is known, never the bather by default', () => {
    const open = pet('milo', { groomerId: null });
    expect(groomerAsked(pairGroups([line(open)], { ...desk, employeeId: null }))).toBe(true);
    // The bather takes the payment on their own phone: still asked.
    const own = pairGroups([line(open)], { ...desk, employeeId: 'sami', staff: true });
    expect(own[0]).toMatchObject({ groomerId: null, asks: true });
    expect(groomerAsked(own)).toBe(true);
    const named = pairGroups([line(open, 'full', { employeeId: 'noura' })], { ...desk, employeeId: 'sami', staff: true });
    expect(groomerAsked(named)).toBe(false);
  });
  it('the same person for both is one person, and nobody for the bath too', () => {
    expect(isPair(pairGroups([line(pet('milo'))], { ...desk, employeeId: 'sami' })[0]!)).toBe(false);
    expect(isPair(pairGroups([line(pet('milo'), 'full', { batherId: null })], desk)[0]!)).toBe(false);
  });
  it('pets paid together each keep their own groomer', () => {
    const groups = pairGroups([line(pet('milo')), line(pet('luna', { groomerId: 'omar' }))], { ...desk, together: true });
    expect(groups.map((g) => g.groomerId)).toEqual(['noura', 'omar']);
    expect(tipPairs(groups)).toEqual([{ groomerId: 'noura', batherId: 'sami' }, { groomerId: 'omar', batherId: 'sami' }]);
  });
  it('sends only what was changed at checkout', () => {
    const at = () => 1;
    expect(linePayload(line(pet('milo')), at)).not.toHaveProperty('bather_id');
    expect(linePayload(line(pet('milo'), 'full', { batherId: null }), at)).toMatchObject({ bather_id: null });
    expect(linePayload(line(pet('milo', { groomerId: null }), 'full', { employeeId: 'noura' }), at)).toMatchObject({ employee_id: 'noura', bather_id: 'sami' });
    expect(linePayload(line(pet('milo'), 'full', { bathBps: 5000 }), at)).toMatchObject({ bath_bps: 5000 });
  });
});

describe('the tip of a shared service', () => {
  const pairs = [{ groomerId: 'noura', batherId: 'sami' }];
  it("is the groomer's, or on their own phone theirs, until someone chooses", () => {
    expect(tipChoice(null, pairs, null)).toEqual({ kind: 'person', id: 'noura' });
    expect(tipChoice(null, pairs, 'sami')).toEqual({ kind: 'person', id: 'sami' });
    expect(tipChoice(null, [], null)).toBeNull();
    // Someone no longer on the bill is not kept.
    expect(tipChoice({ kind: 'person', id: 'omar' }, pairs, null)).toEqual({ kind: 'person', id: 'noura' });
  });
  it('split: half rounded down until a part is typed; all or nothing goes to one person', () => {
    const split = { kind: 'split' as const, ...pairs[0]!, batherMinor: null };
    expect(halfTip(1_501)).toBe(750);
    expect(tipInput(split, 1_500)).toEqual({ tip_employee_id: 'noura', tip_bather_id: 'sami', tip_bather_minor: 750 });
    expect(tipInput({ ...split, batherMinor: 0 }, 1_500)).toEqual({ tip_employee_id: 'noura' });
    expect(tipInput({ ...split, batherMinor: 1_500 }, 1_500)).toEqual({ tip_employee_id: 'sami' });
    expect(tipInput(split, 0)).toEqual({});
  });
});
