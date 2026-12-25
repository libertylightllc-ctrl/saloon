import type { TFunction } from 'i18next';

import type { Size } from '@/features/pets/petRules';

/** A package's sessions of one service: "Haircut × 10", and at a pet salon the sizes they are for: "Bath × 5 (Small)". */
export const sessionsText = (service: string, item: { sessions: number; sizes?: readonly string[] | null }, t: TFunction): string =>
  `${service} × ${item.sessions}${item.sizes?.length ? ` (${item.sizes.map((s) => t(`pets.size.${s as Size}`)).join(', ')})` : ''}`;
