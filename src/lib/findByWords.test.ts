import { findByWords } from './findByWords';

const rows = ['Cash Closing', 'Gift Cards', 'Clôture de caisse', 'تَرتيبات', 'Suppliers & Bills'].map((label) => ({ label }));
const found = (typed: string) => findByWords(typed, rows, (r) => r.label)?.map((r) => r.label);

describe('finding by words', () => {
  it('is off while nothing is typed', () => {
    expect(findByWords('', rows, (r) => r.label)).toBeNull();
    expect(findByWords('   ', rows, (r) => r.label)).toBeNull();
  });
  it('finds by any part of the name, in any order, without accents or vowel marks', () => {
    expect(found('clos')).toEqual(['Cash Closing']);
    expect(found('cards gift')).toEqual(['Gift Cards']);
    expect(found('cloture')).toEqual(['Clôture de caisse']);
    expect(found('ترتيبات')).toEqual(['تَرتيبات']);
    expect(found('xyz')).toEqual([]);
  });
});
