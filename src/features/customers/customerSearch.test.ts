import { customerSearch, putFirst } from './api';

it('searches a number by its digits, a name by name or number (F1)', () => {
  expect(customerSearch('050 123 4567')).toEqual({
    or: 'phone_digits.ilike.%501234567%',
    number: null,
  });
  expect(customerSearch('+974 5551 2345')).toEqual({
    or: 'phone_digits.ilike.%97455512345%',
    number: null,
  });
  expect(customerSearch('Rose')).toEqual({
    or: 'name.ilike.%Rose%,phone.ilike.%Rose%',
    number: null,
  });
});

it('also finds a customer number (H 27): "C-0042" and "c42" only the number, digits the number too', () => {
  expect(customerSearch('C-0042')).toEqual({ or: 'number.eq.42', number: 42 });
  expect(customerSearch('c42')).toEqual({ or: 'number.eq.42', number: 42 });
  expect(customerSearch('0042')).toEqual({
    or: 'name.ilike.%0042%,phone.ilike.%0042%,number.eq.42',
    number: 42,
  });
  expect(customerSearch('42')).toEqual({
    or: 'name.ilike.%42%,phone.ilike.%42%,number.eq.42',
    number: 42,
  });
  expect(customerSearch('5551')).toEqual({
    or: 'phone_digits.ilike.%5551%,number.eq.5551',
    number: 5551,
  });
});

it('puts the customer a number names first, once', () => {
  const a = { id: 'a' };
  const b = { id: 'b' };
  const kept = { id: 'k' };
  expect(putFirst([a, b], b)).toEqual([b, a]);
  expect(putFirst([a, b], kept)).toEqual([kept, a, b]);
  expect(putFirst([a, b], null)).toEqual([a, b]);
});
