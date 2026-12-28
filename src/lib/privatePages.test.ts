import { privatePageAt, withoutLink } from './privatePages';

it('knows a customer’s private pages from the app’s own', () => {
  expect(privatePageAt('/booking/abc')?.name).toBe('My Booking');
  expect(privatePageAt('/r/abc')?.manifest).toBe('/receipt.webmanifest');
  for (const path of ['/', '/b/palm', '/booking', '/gift-cards', '/customers/1', '/reports']) expect(privatePageAt(path)).toBeNull();
});

it('an address that is sent on (an error, a support message) never has the private link in it', () => {
  expect(withoutLink('/booking/abc')).toBe('/booking/private-link');
  expect(withoutLink('/report-card/abc')).toBe('/report-card/private-link');
  expect(withoutLink('/customers/1')).toBe('/customers/1');
});
