import { signedInHome } from './signedInHome';

describe('signedInHome', () => {
  it('sends someone signed in from the Contact page to Help & support', () => {
    expect(signedInHome(['/contact'], false)).toBe('/support');
  });

  it('uses the address bar while the router still reads "/" (a /contact page load)', () => {
    expect(signedInHome(['/', '/contact'], false)).toBe('/support');
  });

  it('keeps pointing to Help & support while the guard is still drawn at the new address', () => {
    expect(signedInHome(['/support', '/contact'], false)).toBe('/support');
  });

  it('sends the other sign-in screens Home, and a platform owner without a salon Home too', () => {
    expect(signedInHome(['/sign-in', '/sign-in'], false)).toBe('/');
    expect(signedInHome(['/forgot-password', '/forgot-password'], false)).toBe('/');
    expect(signedInHome(['/contact', '/contact'], true)).toBe('/');
  });
});
