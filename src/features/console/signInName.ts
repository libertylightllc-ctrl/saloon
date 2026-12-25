import type { Account } from './api';

/** How an account signs in: an owner's email, or a staff member's username at their salon. */
export const signInName = (a: Pick<Account, 'email' | 'username' | 'user_id'>) =>
  a.email ?? (a.username ? `@${a.username}` : a.user_id.slice(0, 8));
