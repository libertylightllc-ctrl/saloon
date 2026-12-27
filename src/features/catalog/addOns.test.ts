import { inOrder, addOnsMinutes, addOnsPrice, chosenAddOns, groupsOnOffer, hasAddOns, toggleAddOn, unanswered, withAddOnNames, type WithAddOns } from './addOns';
import { priceFrom, withPerson } from './staffPrices';

const cut: WithAddOns = {
  id: 'cut',
  name: 'Haircut',
  options: [
    { id: 'length', name: 'Hair Length', pick: 'one', required: true, items: [{ id: 'short', name: 'Short', price_minor: 0, minutes: 0 }, { id: 'long', name: 'Long', price_minor: 2000, minutes: 15 }] },
    { id: 'extras', name: 'Extras', pick: 'any', required: false, items: [{ id: 'wash', name: 'Wash', price_minor: 1000, minutes: 10 }, { id: 'mask', name: 'Mask', price_minor: 3000, minutes: 0 }] },
  ],
};
const shave: WithAddOns = { id: 'shave', name: 'Shave' };

describe('add-ons', () => {
  it('chooses one of a "choose one" group and any of the others', () => {
    let picked = toggleAddOn([cut], [], 'short');
    picked = toggleAddOn([cut], picked, 'long');
    expect(picked).toEqual(['long']);
    picked = toggleAddOn([cut], toggleAddOn([cut], picked, 'wash'), 'mask');
    expect(picked).toEqual(['long', 'wash', 'mask']);
    expect(toggleAddOn([cut], picked, 'wash')).toEqual(['long', 'mask']);
  });
  it('counts only those of the services still chosen', () => {
    expect(chosenAddOns([cut, shave], ['mask', 'long'])).toHaveLength(2);
    expect(chosenAddOns([cut], ['mask', 'long']).map((o) => o.name)).toEqual(['Long', 'Mask']);
    expect(chosenAddOns([shave], ['mask', 'long'])).toEqual([]);
    expect(addOnsPrice(chosenAddOns([cut], ['long', 'wash']))).toBe(3000);
    expect(addOnsMinutes(chosenAddOns([cut], ['long', 'wash']))).toBe(25);
    expect([hasAddOns([cut]), hasAddOns([shave])]).toEqual([true, false]);
  });
  it('asks for a required group until it is answered', () => {
    expect(unanswered([cut], ['wash'])?.name).toBe('Hair Length');
    expect(unanswered([cut], ['short'])).toBeNull();
    expect(unanswered([shave], [])).toBeNull();
  });
  it('offers what is on, in the salon order', () => {
    const rows = [
      { id: 'b', name: 'B', pick: 'any', required: false, sort: 1, items: [{ id: '1', name: 'Off', price_minor: 1, minutes: 0, active: false, sort: 0 }] },
      { id: 'a', name: 'A', pick: 'one', required: true, sort: 0, items: [{ id: '3', name: 'Second', price_minor: 1, minutes: 0, active: true, sort: 1 }, { id: '2', name: 'First', price_minor: 1, minutes: 0, active: true, sort: 0 }] },
    ];
    expect(groupsOnOffer(rows).map((g) => [g.name, g.items.map((o) => o.name)])).toEqual([['A', ['First', 'Second']]]);
  });
  it('writes a service with its add-ons', () => {
    expect(withAddOnNames('Haircut', [{ name: 'Long' }, { name: 'Wash' }])).toBe('Haircut (Long, Wash)');
    expect(withAddOnNames('Haircut', undefined)).toBe('Haircut');
  });
});

describe('price by person', () => {
  const service = { price_minor: 5000, duration_min: 30, staff_prices: [{ employee_id: 'senior', price_minor: 8000, duration_min: null }, { employee_id: 'slow', price_minor: null, duration_min: 45 }] };
  it('uses their own price or time, and the usual one where empty', () => {
    expect(withPerson(service, 'senior')).toMatchObject({ price_minor: 8000, duration_min: 30 });
    expect(withPerson(service, 'slow')).toMatchObject({ price_minor: 5000, duration_min: 45 });
    expect(withPerson(service, null)).toBe(service);
    expect(withPerson(service, 'other')).toBe(service);
  });
  it('says From only when the prices differ', () => {
    expect(priceFrom(service)).toBe(5000);
    expect(priceFrom({ ...service, staff_prices: [{ employee_id: 'junior', price_minor: 3000, duration_min: null }] })).toBe(3000);
    expect(priceFrom({ ...service, staff_prices: [{ employee_id: 'slow', price_minor: null, duration_min: 45 }] })).toBeNull();
    expect(priceFrom({ price_minor: 5000, duration_min: 30 })).toBeNull();
  });
});

test('an amount with its plus stays one piece in a right-to-left line', () => {
  expect(inOrder('+30')).toBe('\u2066+30\u2069');
});
