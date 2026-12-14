import { signedInHome } from './signedInHome';

describe('a signed-in person on a sign-in screen', () => {
  it('opens Help & support from the Contact page (A-to-Z answers, 14 Dec 2026)', () => {
    expect(signedInHome('/contact', false)).toBe('/support');
  });

  it('keeps pointing to Help & support while the guard is still drawn at the new address', () => {
    expect(signedInHome('/support', false)).toBe('/support');
  });

  it('opens Home from the other sign-in screens, and a platform owner without a salon always goes Home', () => {
    expect(signedInHome('/sign-in', false)).toBe('/');
    expect(signedInHome('/welcome', false)).toBe('/');
    expect(signedInHome('/contact', true)).toBe('/');
  });
});
