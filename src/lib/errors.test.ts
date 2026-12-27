import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import es from '@/locales/es.json';
import fr from '@/locales/fr.json';
import hi from '@/locales/hi.json';
import pt from '@/locales/pt.json';
import ur from '@/locales/ur.json';

import { AppError, ERROR_CODES, errorCode, errorDetail } from './errors';

describe('errorCode', () => {
  it('reads RPC codes with and without detail', () => {
    expect(errorCode({ message: 'payment_mismatch: due 7000 paid 6000' })).toBe('payment_mismatch');
    expect(errorCode({ message: 'slot_taken' })).toBe('slot_taken');
    expect(errorDetail({ message: 'insufficient_stock: Beard Color, Gloves' })).toBe('Beard Color, Gloves');
  });

  it('recognises auth and network failures', () => {
    expect(errorCode(new Error('Invalid login credentials'))).toBe('wrong_password');
    expect(errorCode(new Error('User is banned'))).toBe('disabled');
    expect(errorCode(new TypeError('Network request failed'))).toBe('no_internet');
    expect(errorCode(new TypeError('Failed to fetch'))).toBe('no_internet');
    expect(errorCode(new Error('User already registered'))).toBe('email_taken');
    expect(errorCode(new Error('Token has expired or is invalid'))).toBe('invalid_code');
  });

  it('tells a slow or failing server apart from a wrong password', () => {
    // GoTrue's own deadline (504), a database statement timeout and a gateway error.
    expect(errorCode({ message: 'Processing this request timed out, please retry after a moment.', status: 504 })).toBe('server_busy');
    expect(errorCode({ message: 'canceling statement due to statement timeout', code: '57014' })).toBe('server_busy');
    expect(errorCode({ message: 'An invalid response was received from the upstream server', status: 502 })).toBe('server_busy');
    expect(errorCode({ message: 'Invalid login credentials', status: 400 })).toBe('wrong_password');
  });

  it('falls back to permission and unknown', () => {
    expect(errorCode({ message: 'permission denied for table services', code: '42501' })).toBe('not_allowed');
    expect(errorCode(new Error('something odd'))).toBe('unknown');
    expect(errorCode(new AppError('unknown_salon'))).toBe('unknown_salon');
  });
});

describe('error messages', () => {
  it('every error code has an English message', () => {
    const messages = en.errors as Record<string, string>;
    expect(ERROR_CODES.filter((code) => !messages[code])).toEqual([]);
  });

  it('no code is listed twice: two meanings would share one message', () => {
    expect(ERROR_CODES.filter((code, i) => ERROR_CODES.indexOf(code) !== i)).toEqual([]);
  });

  it('invalid_pin stays the switch-login PIN (a wrong place on the map uses the same code, and the app never sends one)', () => {
    expect(en.errors.invalid_pin).toContain('4 digits');
  });

  // The database and the app go live one after the other (25 Dec 2026): the app must have its own words for each new rule.
  it.each([
    ['empty_drawer_check', '22023'], ['count_again', '22023'], ['confirm_difference', '22023'], ['owner_must_approve', '42501'],
    ['tip_person_required', '22023'], ['tip_has_name', '22023'], ['reason_required', '22023'],
    ['visit_has_bill', '22023'], ['visit_is_ready', '22023'], ['visit_is_done', '22023'], ['visit_has_deposit', '22023'],
  ])('%s is explained in all seven languages, in its own words', (message, code) => {
    expect(errorCode({ message, code })).toBe(message);
    const texts = [en, ar, ur, hi, es, fr, pt].map((l) => (l.errors as Record<string, string>)[message]);
    expect(texts.every(Boolean)).toBe(true);
    expect(new Set(texts).size).toBe(7);
    [en, ar, ur, hi, es, fr, pt].forEach((l, i) => expect(texts[i]).not.toBe(l.errors.unknown));
  });
});
