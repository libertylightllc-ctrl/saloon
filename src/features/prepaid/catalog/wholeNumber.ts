/**
 * What a whole-number field can take (Release 3.1, part D): the typed text is checked, never changed. "0.8" stays
 * "0.8" and the field says "Whole numbers only, for example 1"; a number outside the field's range says the range
 * (owner's report of 20 Dec: 0.8 used to become 8).
 */
import { normalizeDigits } from '@/lib/money';

export type WholeCheck =
  | { kind: 'empty' }
  | { kind: 'ok'; value: number }
  /** Not a whole number; `example` is the nearest whole number the field takes. */
  | { kind: 'notWhole'; example: number }
  | { kind: 'range'; min: number; max: number };

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Arabic-Indic, Urdu and Devanagari digits count as digits; spaces around the number are ignored. */
export function checkWhole(text: string, min: number, max: number): WholeCheck {
  const typed = normalizeDigits(text).trim();
  if (typed === '') return { kind: 'empty' };
  if (/^\d+$/.test(typed)) {
    const n = Number(typed);
    return n >= min && n <= max ? { kind: 'ok', value: n } : { kind: 'range', min, max };
  }
  const approx = Number(typed.replace(',', '.'));
  return {
    kind: 'notWhole',
    example: clamp(Number.isFinite(approx) ? Math.round(approx) : 10, min, max),
  };
}

export const isWrong = (check: WholeCheck) => check.kind === 'notWhole' || check.kind === 'range';
