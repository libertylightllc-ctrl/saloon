import { firstName, groupMinutes, guestInput, guestsReady, guestVisit, isGuestVisit, newGuest, samePerson } from './guests';

const cut = { id: 'cut', name: 'Haircut', price_minor: 5000, duration_min: 30, buffer_min: 5, options: [{ id: 'g', name: 'Length', pick: 'one' as const, required: false, items: [{ id: 'long', name: 'Long', price_minor: 1000, minutes: 10 }] }] };
const wash = { id: 'wash', name: 'Wash', price_minor: 2000, duration_min: null, buffer_min: 0 };
const sara = { ...newGuest('1', 'Sara'), serviceIds: ['cut'], addOnIds: ['long', 'gone'] };

describe('a group of guests', () => {
  it('needs two guests, each with a name and a service', () => {
    expect(guestsReady([sara])).toBe(false);
    expect(guestsReady([sara, newGuest('2', 'Noor')])).toBe(false);
    expect(guestsReady([sara, { ...sara, key: '2', name: ' ' }])).toBe(false);
    expect(guestsReady([sara, { ...sara, key: '2', name: 'Noor' }])).toBe(true);
  });
  it('one person cannot do two guests at the same time, but can one after the other', () => {
    const two = [{ ...sara, employeeId: 'e' }, { ...sara, employeeId: 'e' }];
    expect(samePerson(two, 'together')).toBe(true);
    expect(samePerson(two, 'after')).toBe(false);
    expect(samePerson([sara, sara], 'together')).toBe(false);
  });
  it('adds up each guest with their add-ons', () => {
    expect(guestVisit(sara, [cut, wash])).toMatchObject({ price: 6000, minutes: 45 });
    expect(guestVisit({ ...sara, serviceIds: ['wash'] }, [cut, wash])).toMatchObject({ price: 2000, minutes: 30, addOns: [] });
    expect(groupMinutes([45, 30], 'together')).toBe(45);
    expect(groupMinutes([45, 30], 'after')).toBe(75);
  });
  it('sends only add-ons that are still there', () => {
    expect(guestInput(sara, guestVisit(sara, [cut]).addOns)).toEqual({ name: 'Sara', service_ids: ['cut'], option_ids: ['long'], employee_id: null });
    expect(guestInput(sara, [])).not.toHaveProperty('option_ids');
  });
  it('a pet’s group is not a group of guests', () => {
    expect(isGuestVisit({ group_id: 'g', pet_id: null, pet_size: null })).toBe(true);
    expect(isGuestVisit({ group_id: 'g', pet_id: 'p', pet_size: null })).toBe(false);
    expect(isGuestVisit({ group_id: null, pet_id: null, pet_size: null })).toBe(false);
  });
  it('takes the first name', () => expect(firstName('  Sara Karim ')).toBe('Sara'));
});
