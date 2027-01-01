import { oldKind, wpsNone } from './kinds';

it('old papers: only numbers, only copies, or both', () => {
  expect(oldKind([{ path: null, number: '1' }])).toBe('numbers');
  expect(oldKind([{ path: 'a', number: null }])).toBe('copies');
  expect(oldKind([{ path: 'a', number: null }, { path: null, number: '1' }])).toBe('both');
});
it('WPS: no payroll yet, or nobody in it is on WPS', () => {
  expect(wpsNone({ salaries: 0 })).toBe('compliance.wps.none');
  expect(wpsNone({})).toBe('compliance.wps.none');
  expect(wpsNone({ salaries: 1 })).toBe('compliance.wps.noneWps');
});
