/** Women's beauty parlours (ladies salons, beauty parlours and spa): rose (owner's brief of 13 Dec 2026). */
import M from './midnight.json';
import { salonLook } from './salonLook';
import { type Theme } from './tokens';

export const ladies: Theme = salonLook('ladies', M['ladies-accent'], M['ladies-tint']);
