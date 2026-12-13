/** Beauty and wellness studios: sage green (owner's brief of 13 Dec 2026). */
import M from './midnight.json';
import { salonLook } from './salonLook';
import { type Theme } from './tokens';

export const wellness: Theme = salonLook('wellness', M['wellness-accent'], M['wellness-tint']);
