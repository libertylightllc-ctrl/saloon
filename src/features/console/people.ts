import type { TFunction } from 'i18next';

/** A name the server gives for a login: one that was deleted comes as "Deleted user", said in the reader's language. */
export function personName(name: string | null | undefined, t: TFunction): string | null {
  return name === 'Deleted user' ? t('console.accounts.deletedUser') : (name ?? null);
}
