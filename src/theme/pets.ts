/** Pet grooming salons: warm brown (Release 6, owner, 23 Dec 2026). */
import M from './midnight.json';
import { salonLook } from './salonLook';
import { type Theme } from './tokens';

export const pets: Theme = salonLook('pets', M['pets-accent'], M['pets-tint']);
