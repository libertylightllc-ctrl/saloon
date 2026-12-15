import { createElement } from 'react';

import { lineDirection, plainText } from './textDirection';

describe('lineDirection (Arabic and Urdu screens)', () => {
  it('reads a line with an Arabic or Urdu word right to left, whatever word comes first', () => {
    expect(lineDirection('Studio Nine · اتوار 13 دسمبر')).toBe('rtl');
    expect(lineDirection('SMS یا WhatsApp پر آفرز لینا چاہتے ہیں')).toBe('rtl');
    expect(lineDirection(['⁨Hannah Weber⁩', ' · ', '⁨الاثنين 14 ديسمبر⁩'])).toBe('rtl');
    expect(lineDirection('2 · ⁨USD 48.00⁩ للواحدة')).toBe('rtl');
  });

  it('keeps amounts, phone numbers, IBANs and times left to right, so their digit groups never swap', () => {
    for (const line of ['USD 1,740.00', '-USD 50.00', '+971 50 123 4567', 'AE07 0331 2345 6789 0123 456', '10:00 – 11:00', 'Studio Nine', 42]) {
      expect(lineDirection(line)).toBe('ltr');
    }
  });

  it('treats a line that holds another element as right to left (the element sets its own direction)', () => {
    expect(lineDirection(['USD ', createElement('span', { key: 'n' }, '5')])).toBe('rtl');
  });
});

describe('plainText', () => {
  it('joins strings and numbers and skips empty children', () => {
    expect(plainText(['USD ', 12, null, false, undefined, '.00'])).toBe('USD 12.00');
    expect(plainText(undefined)).toBe('');
  });

  it('is null when a child is an element', () => {
    expect(plainText(['a', createElement('span', { key: 'b' })])).toBeNull();
  });
});
