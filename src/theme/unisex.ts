/** Unisex salons: ocean blue (owner's brief of 13 Dec 2026). */
import M from './midnight.json';
import { salonLook } from './salonLook';
import { type Theme } from './tokens';

export const unisex: Theme = salonLook('unisex', M['unisex-accent'], M['unisex-tint']);
