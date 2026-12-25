/** The questions before a cash count is sent, the same as the database asks (152_cash_count_checks.test.sql). */
import { countedAgain, hasWords, isBig, NO_CHECKS, nextStep, stepFromError } from './checks';

describe('a reason in words', () => {
  it.each(['Change given twice', 'Coins short 3.50', 'نقص الفكة', 'چھٹے کم تھے', 'छुट्टे कम थे', 'Faltó cambio', 'ok2 no', '找错钱', 'Été'])(
    'takes %s',
    (text) => expect(hasWords(text)).toBe(true),
  );
  it.each([null, '', '   ', '1209.11', '???', '. . .', '-----', '١٢٠٩٫١١', '۱۲۰۹', '१२०९', 'aaaa', 'x', 'ab', '😀😀😀😀', 'ــــــ', '(1)(2)(3)'])(
    'does not take %s',
    (text) => expect(hasWords(text)).toBe(false),
  );
});

describe('what is asked, and in which order', () => {
  const big = 10_000;
  it('asks nothing for a count that fits, or a small difference', () => {
    expect(nextStep(50_000, 50_000, big, NO_CHECKS)).toBeNull();
    expect(nextStep(40_001, 50_000, big, NO_CHECKS)).toBeNull();
    expect(isBig(0, 0)).toBe(false);
  });

  it('asks about an empty drawer only while cash is expected', () => {
    expect(nextStep(0, 0, big, NO_CHECKS)).toBeNull();
    expect(nextStep(0, 5_000, big, NO_CHECKS)).toBe('empty');
    expect(nextStep(0, 5_000, big, { ...NO_CHECKS, empty: true })).toBeNull();
  });

  it('an empty drawer with a lot expected: empty, then again, then the amount', () => {
    const empty = { ...NO_CHECKS, empty: true };
    expect(nextStep(0, 120_911, big, NO_CHECKS)).toBe('empty');
    expect(nextStep(0, 120_911, big, empty)).toBe('again');
    expect(nextStep(0, 120_911, big, { ...empty, again: 0 })).toBe('confirm');
    expect(nextStep(0, 120_911, big, { ...empty, again: 0, difference: -120_911 })).toBeNull();
  });

  it('counts from the limit itself, too much as well as too little', () => {
    expect(nextStep(60_000, 50_000, big, NO_CHECKS)).toBe('again');
    expect(nextStep(40_000, 50_000, big, NO_CHECKS)).toBe('again');
  });

  it('asks for the amount again when a sale changed the expected cash meanwhile', () => {
    const given = { ...NO_CHECKS, again: 30_000, difference: -20_000 };
    expect(nextStep(30_000, 50_000, big, given)).toBeNull();
    expect(nextStep(30_000, 52_000, big, given)).toBe('confirm');
  });

  it('knows nothing with the blind count: the database asks', () => {
    expect(nextStep(0, null, big, NO_CHECKS)).toBeNull();
    expect(stepFromError({ message: 'empty_drawer_check' })).toBe('empty');
    expect(stepFromError({ message: 'count_again' })).toBe('again');
    expect(stepFromError({ message: 'confirm_difference' })).toBe('confirm');
    expect(stepFromError({ message: 'reason_required' })).toBeNull();
  });
});

describe('counting again', () => {
  it('the same amount stands', () => {
    expect(countedAgain(30_000, 30_000, { ...NO_CHECKS, empty: true })).toEqual({ count: 30_000, checks: { ...NO_CHECKS, empty: true, again: 30_000 } });
  });

  it('another amount is the new count, asked for once more, and the first is kept', () => {
    const second = countedAgain(30_000, 35_000, NO_CHECKS);
    expect(second).toEqual({ count: 35_000, checks: { ...NO_CHECKS, first: 30_000 } });
    expect(countedAgain(35_000, 36_000, second.checks).checks.first).toBe(30_000);
  });
});
