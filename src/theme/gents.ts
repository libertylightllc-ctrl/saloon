/**
 * Gents salons and barber shops wear Saloqo's one look, "Midnight & Mint" (midnight.ts, premium redesign Part 4); only the
 * words follow the salon type (useTerms: Barber or Stylist).
 */
import { midnight } from './midnight';
import { type Theme } from './tokens';

export const gents: Theme = { ...midnight, mode: 'gents' };
