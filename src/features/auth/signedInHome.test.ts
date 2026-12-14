import { signedInHome } from './signedInHome';

describe('signedInHome', () => {
  it('sends someone signed in from the Contact page to Help & support', () => {
    expect(signedInHome('/contact', false, false)).toBe('/support');
  });

  it('a website page opened at /contact: Help & support even while the router reads "/"', () => {
    expect(signedInHome('/', true, false)).toBe('/support');
  });

  it('keeps pointing to Help & support while the guard is still drawn at the new address', () => {
    expect(signedInHome('/support', false, false)).toBe('/support');
  });

  it('sends the other sign-in screens Home, and a platform owner without a salon Home too', () => {
    expect(signedInHome('/', false, false)).toBe('/');
    expect(signedInHome('/sign-in', false, false)).toBe('/');
    expect(signedInHome('/forgot-password', false, false)).toBe('/');
    expect(signedInHome('/contact', true, true)).toBe('/');
  });
});
