import { draftProblem, draftsInput, draftsOf, type GroupDraft } from './addOnDrafts';

const saved = [{ id: 'g', name: 'Hair Length', pick: 'one' as const, required: true, items: [{ id: 'o', name: 'Long', price_minor: 2000, minutes: 0 }] }];

it('saves what was read unchanged', () => {
  expect(draftsInput(draftsOf(saved))).toEqual(saved);
  expect(draftsOf(undefined)).toEqual([]);
});

it('says what is missing', () => {
  const [g] = draftsOf(saved) as [GroupDraft];
  expect(draftProblem(g)).toBeNull();
  expect(draftProblem({ ...g, name: ' ' })).toBe('group');
  expect(draftProblem({ ...g, items: [] })).toBe('items');
  expect(draftProblem({ ...g, items: [{ ...g.items[0]!, name: '' }] })).toBe('item');
});

it('sends an empty price or time as none, and "required" only when one is chosen', () => {
  expect(draftsInput([{ key: 'n', name: ' Extras ', pick: 'any', required: true, items: [{ key: 'm', name: 'Wash ', price_minor: null, minutes: null }] }])).toEqual([
    { name: 'Extras', pick: 'any', required: false, items: [{ name: 'Wash', price_minor: 0, minutes: 0 }] },
  ]);
});
