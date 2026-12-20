import { deleteCase, shortList } from './listText';

describe('shortList', () => {
  it('shows a short list in full', () => {
    expect(shortList([])).toEqual({ list: '', more: 0 });
    expect(shortList(['Haircut × 10'])).toEqual({ list: 'Haircut × 10', more: 0 });
    expect(shortList(['A', 'B', 'C'])).toEqual({ list: 'A · B · C', more: 0 });
  });

  it('cuts a long list to two names and the count of the rest', () => {
    expect(shortList(['A', 'B', 'C', 'D'])).toEqual({ list: 'A · B', more: 2 });
    expect(shortList(['A', 'B', 'C', 'D', 'E', 'F'])).toEqual({ list: 'A · B', more: 4 });
    expect(shortList(['A', 'B', 'C'], 2)).toEqual({ list: 'A', more: 2 });
  });
});

describe('deleteCase', () => {
  it('never sold: deleted completely', () => {
    expect(deleteCase(undefined)).toEqual({ kind: 'never' });
    expect(deleteCase({ active: 0, sold: 0 })).toEqual({ kind: 'never' });
  });

  it('sold before but nobody holds it now: stops selling', () => {
    expect(deleteCase({ active: 0, sold: 3 })).toEqual({ kind: 'soldNone' });
  });

  it('held now: stops selling, with how many customers hold it', () => {
    expect(deleteCase({ active: 2, sold: 5 })).toEqual({ kind: 'held', count: 2 });
  });
});
