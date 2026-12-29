import { firstTiles } from './firstTiles';

const items = 'abcdefgh'.split('').map((key) => ({ key }));
const keys = (chosen: string | null) =>
  firstTiles(items, chosen)
    .map((x) => x.key)
    .join('');

test('the first six, and a chosen one further down in the last place', () => {
  expect(keys(null)).toBe('abcdef');
  expect(keys('b')).toBe('abcdef');
  expect(keys('f')).toBe('abcdef');
  expect(keys('h')).toBe('abcdeh');
  expect(keys('not there')).toBe('abcdef');
  expect(firstTiles(items.slice(0, 3), 'b')).toHaveLength(3);
});
