import {
  customerLine,
  customerNo,
  customerNoInText,
  isPrefixedNo,
  parseCustomerNo,
} from './number';

describe('customer numbers (H 27)', () => {
  it('shows at least four digits, more after 9,999, in Latin letters and digits only', () => {
    expect(customerNo(1)).toBe('C-0001');
    expect(customerNo(42)).toBe('C-0042');
    expect(customerNo(9999)).toBe('C-9999');
    expect(customerNo(12345)).toBe('C-12345');
    expect(customerNo(42)).toMatch(/^[\x20-\x7E]+$/);
  });

  it('reads a number however it is typed', () => {
    for (const typed of ['C-0042', 'c42', 'C 42', 'c-42', ' C-0042 ', '#42', '0042', '42']) {
      expect(parseCustomerNo(typed)).toBe(42);
    }
    expect(parseCustomerNo('C-12345')).toBe(12345);
  });

  it('is not a number for names, phones with + or spaces, 0 or one too long', () => {
    for (const typed of [
      'Fatima',
      'Ca',
      '050 123 4567',
      '+971501234567',
      '0',
      'C-0',
      '',
      '99999999999',
    ]) {
      expect(parseCustomerNo(typed)).toBeNull();
    }
  });

  it('knows a number typed with its C (only the number) from bare digits (also a phone or a name)', () => {
    expect(isPrefixedNo('C-0042')).toBe(true);
    expect(isPrefixedNo('c42')).toBe(true);
    expect(isPrefixedNo('42')).toBe(false);
    expect(isPrefixedNo('Carla')).toBe(false);
  });

  it('puts the number and the phone on one line, so two customers with one name look different', () => {
    expect(customerLine({ number: 42, phone: '+971 50 123 4567' }, 'No phone', 'AE')).toBe(
      'C-0042 · +971 50 123 4567',
    );
    expect(customerLine({ number: 43, phone: null }, 'No phone', 'AE')).toBe('C-0043 · No phone');
    // However it was typed, one look for the country.
    expect(customerLine({ number: 45, phone: '0501234567' }, 'No phone', 'AE')).toBe('C-0045 · +971 50 123 4567');
    // Without a number: only the phone.
    expect(customerLine({ phone: '+971 50 123 4567' }, 'No phone', 'AE')).toBe('+971 50 123 4567');
    expect(customerLine({ phone: null }, 'No phone', 'AE')).toBeUndefined();
    // A stylist's own client: the number, and the phone only when the owner allows (never "No phone").
    expect(customerLine({ number: 44, phone: null }, 'No phone', 'AE', true)).toBe('C-0044');
    expect(customerLine({ number: 44, phone: '+971 50 123 4567' }, 'No phone', 'AE', true)).toBe(
      'C-0044 · +971 50 123 4567',
    );
  });
});

describe('customerNoInText', () => {
  it('keeps C-0042 in one piece in a right-to-left sentence, and leaves it as it is otherwise', () => {
    expect(customerNoInText(42, true)).toBe('C-\u20600042');
    expect(customerNoInText(42, false)).toBe('C-0042');
  });
});
