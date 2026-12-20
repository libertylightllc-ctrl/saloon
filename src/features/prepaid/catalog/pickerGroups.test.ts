import { groupServices, OTHER } from './pickerGroups';

const categories = [
  { id: 'hair', name: 'Hair' },
  { id: 'beard', name: 'Beard' },
  { id: 'empty', name: 'Nails' },
];
const services = [
  { id: 's1', name: 'Haircut', price_minor: 2_500, category_id: 'hair' },
  { id: 's2', name: 'Kids Cut', price_minor: 1_500, category_id: 'hair' },
  { id: 's3', name: 'Beard Trim', price_minor: 1_500, category_id: 'beard' },
  { id: 's4', name: 'Café Facial', price_minor: 5_000, category_id: null },
  { id: 's5', name: 'Old Massage', price_minor: 9_000, category_id: 'archived-category' },
];

describe('groupServices', () => {
  it("groups by category in the categories' order, with the services without one last", () => {
    const groups = groupServices(services, categories, '');
    expect(groups.map((g) => [g.key, g.name, g.services.map((s) => s.id)])).toEqual([
      ['hair', 'Hair', ['s1', 's2']],
      ['beard', 'Beard', ['s3']],
      [OTHER, null, ['s4', 's5']],
    ]);
  });

  it('filters by part of the name, ignoring case and accents', () => {
    expect(
      groupServices(services, categories, 'CUT').flatMap((g) => g.services.map((s) => s.id)),
    ).toEqual(['s1', 's2']);
    expect(
      groupServices(services, categories, 'cafe').flatMap((g) => g.services.map((s) => s.id)),
    ).toEqual(['s4']);
    expect(groupServices(services, categories, '  trim ').map((g) => g.key)).toEqual(['beard']);
  });

  it("matches a category's name too", () => {
    expect(
      groupServices(services, categories, 'hair').flatMap((g) => g.services.map((s) => s.id)),
    ).toEqual(['s1', 's2']);
  });

  it('is empty when nothing matches', () => {
    expect(groupServices(services, categories, 'pedicure')).toEqual([]);
    expect(groupServices([], categories, '')).toEqual([]);
  });
});
