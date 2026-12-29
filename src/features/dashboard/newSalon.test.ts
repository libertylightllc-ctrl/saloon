import { greetingName } from './greeting';
import { isNewSalon, mayDo, newSalonDone, readPutOff, savePutOff } from './newSalon';
import { shares } from './shares';

const none = newSalonDone({ services: false, staff: false, booking: false }, false);
const all = newSalonDone({ services: true, staff: true, booking: true }, true);

test('the new salon’s Home stays until all is done, put off, or the first sale is made', () => {
  expect(isNewSalon(false, none, [])).toBe(true);
  expect(isNewSalon(false, none, ['services', 'team', 'hours'])).toBe(true);
  expect(isNewSalon(false, none, ['services', 'team', 'hours', 'link'])).toBe(false);
  expect(isNewSalon(false, all, [])).toBe(false);
  // A salon at work never sees it.
  expect(isNewSalon(true, none, [])).toBe(false);
});

test('what is put off is kept per salon on this device, and the usual Home can be chosen for good', () => {
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) },
  });
  savePutOff('a', ['team', 'link']);
  expect(readPutOff('a')).toEqual(['team', 'link']);
  expect(readPutOff('b')).toEqual([]);
  store.set('sq_new_home_a', '{broken');
  expect(readPutOff('a')).toEqual([]);
  savePutOff('a', null);
  expect(readPutOff('a')).toBeNull();
});

test('the shares always make 100', () => {
  expect(shares([1, 1, 1])).toEqual([34, 33, 33]);
  expect(shares([0, 0, 0, 0])).toEqual([0, 0, 0, 0]);
  expect(shares([12_500, 0, 37_500, 0])).toEqual([25, 0, 75, 0]);
  expect(shares([999, 1]).reduce((a, b) => a + b)).toBe(100);
});

test('a long full name leaves the first name in the greeting', () => {
  expect(greetingName('Test Owner')).toBe('Test Owner');
  expect(greetingName('  Abdulrahman   Al Mansoori ')).toBe('Abdulrahman');
});

test('a manager opens only the steps their login may change; the owner all', () => {
  const steps = ['type', 'services', 'team', 'hours', 'link'] as const;
  expect(steps.filter((s) => mayDo(s, 'manager'))).toEqual(['hours']);
  expect(steps.filter((s) => mayDo(s, 'owner'))).toEqual([...steps]);
});
