import { composePhone, phoneValueValid, startPhone } from './PhoneField';

let mockZone: string | null = 'Asia/Dubai';
jest.mock('@/features/setup/CountryStep', () => ({
  guessCountry: () => (mockZone === 'Asia/Dubai' ? { dial: '+971' } : mockZone === 'Europe/London' ? { dial: '+44' } : null),
}));
// Only the plain functions are tested here, not the field on the screen.
jest.mock('@/ui', () => ({}));

it('a form starts with the code of where the device is, and with none when it does not say (owner, 31 Dec 2026)', () => {
  expect(startPhone()).toEqual({ dial: '971', number: '' });
  mockZone = 'Europe/London';
  expect(startPhone().dial).toBe('44');
  mockZone = null;
  expect(startPhone().dial).toBe('');
});

it('a number needs a country code; no number is fine', () => {
  expect(phoneValueValid({ dial: '', number: '' })).toBe(true);
  expect(phoneValueValid({ dial: '', number: '050 123 4567' })).toBe(false);
  expect(phoneValueValid({ dial: '971', number: '050 123 4567' })).toBe(true);
  expect(composePhone({ dial: '971', number: '050 123 4567' })).toBe('+971501234567');
});
