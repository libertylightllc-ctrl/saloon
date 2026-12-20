import { phoneKey, phoneVerdict, shouldCheckPhone } from './phoneCheck';

const owner = { id: 'c1', name: 'Fatima Ali', number: 42 };

describe('the same phone on two customers (H 28)', () => {
  it('compares phones as they are saved, however typed', () => {
    expect(phoneKey('050 123 4567', 'AE')).toBe('971501234567');
    expect(phoneKey('+971 50 123 4567', 'AE')).toBe('971501234567');
    expect(phoneKey('', 'AE')).toBeNull();
    expect(phoneKey('12', 'AE')).toBeNull();
  });

  it('asks for a new phone, not for the one the customer already has', () => {
    expect(shouldCheckPhone('050 123 4567', null, 'AE')).toBe(true);
    expect(shouldCheckPhone('050 123 4567', '+971 50 123 4567', 'AE')).toBe(false);
    expect(shouldCheckPhone('050 765 4321', '+971 50 123 4567', 'AE')).toBe(true);
    expect(shouldCheckPhone('', null, 'AE')).toBe(false);
  });

  it('never saves past the question without Save Anyway for that phone', () => {
    expect(phoneVerdict([], '971501234567', null)).toBe('save');
    expect(phoneVerdict([owner], '971501234567', null)).toBe('ask');
    expect(phoneVerdict([owner], '971501234567', '971501234567')).toBe('save');
    // Save Anyway was for another phone: ask again.
    expect(phoneVerdict([owner], '971501234567', '971507654321')).toBe('ask');
  });
});
