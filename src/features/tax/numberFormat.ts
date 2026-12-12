/**
 * Amounts on receipts the way the salon's country writes them (brief B5): 1,234.56 (en) · 1.234,56 (eu) · 1 234,56
 * (space: Finland, Estonia) · 1,23,456.78 (in: India's lakh grouping). Written here, not with Intl, so every phone and
 * the website print exactly the same characters.
 */
import type { NumberStyle } from './types';

const NBSP = ' ';

function group(digits: string, style: NumberStyle): string {
  const sep = style === 'eu' ? '.' : style === 'space' ? NBSP : ',';
  if (style === 'in' && digits.length > 3) {
    const head = digits.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, sep);
    return `${head}${sep}${digits.slice(-3)}`;
  }
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
}

/** "1,234.56" from 123456 minor units with 2 decimals. */
export function formatNumber(minor: number, decimals: number, style: NumberStyle = 'en'): string {
  const negative = minor < 0;
  const digits = Math.abs(Math.trunc(minor)).toString().padStart(decimals + 1, '0');
  const whole = decimals > 0 ? digits.slice(0, -decimals) : digits;
  const fraction = decimals > 0 ? digits.slice(-decimals) : '';
  const point = style === 'eu' || style === 'space' ? ',' : '.';
  return `${negative ? '-' : ''}${group(whole, style)}${fraction ? point + fraction : ''}`;
}

/** "CAD 80.48", "-EUR 3,50": the currency code first, as on every Saloqo receipt. */
export function formatAmountIn(minor: number, currency: string, decimals: number, style: NumberStyle = 'en'): string {
  const n = formatNumber(Math.abs(minor), decimals, style);
  return `${minor < 0 ? '-' : ''}${currency}${NBSP}${n}`;
}

/** A tax rate as printed: 5, 9.975, 25.5 (the country's decimal mark), with "%". */
export function formatRate(rate: number, style: NumberStyle = 'en'): string {
  const text = String(Number(rate.toFixed(3)));
  return `${style === 'eu' || style === 'space' ? text.replace('.', ',') : text}%`;
}
