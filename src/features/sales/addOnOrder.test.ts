import { lineName } from '@/features/tax/receiptBenefits';

import { addOnsUnderServices } from './addOnOrder';

it('a sale without add-ons keeps its lines exactly', () => {
  const lines = [{ id: 'b' }, { id: 'a', option_of: null }];
  expect(addOnsUnderServices(lines)).toBe(lines);
});
it('each add-on goes under its service, with a plus', () => {
  const lines = [{ id: 'cut' }, { id: 'oil' }, { id: 'long', option_of: 'cut' }, { id: 'wash', option_of: 'cut' }];
  expect(addOnsUnderServices(lines).map((l) => l.id)).toEqual(['cut', 'long', 'wash', 'oil']);
  expect(lineName({ kind: 'custom', name_snapshot: 'Long', option_of: 'cut' }, (k) => k)).toBe('+ Long');
  expect(lineName({ kind: 'custom', name_snapshot: 'Long', option_of: 'cut', pet_name: 'Rex' }, (k) => k)).toBe('+ Rex: Long');
});
