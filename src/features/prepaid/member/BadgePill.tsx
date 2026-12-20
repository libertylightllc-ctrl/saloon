import { useTranslation } from 'react-i18next';

import { useDates } from '@/lib/useDates';
import { StatusPill } from '@/ui';

import type { BadgeLook } from './look';

/** A package's or membership's status badge on the customer page, in the Member badge's colours (look.ts). */
export function BadgePill({ look, testID }: { look: BadgeLook; testID?: string }) {
  const { t } = useTranslation();
  const dates = useDates();
  const label =
    look.key === 'prepaid.common.pausedUntil'
      ? t(look.key, { date: dates.day(look.date ?? '', 'd MMM') })
      : t(look.key);
  return <StatusPill tone={look.tone} label={label} testID={testID} />;
}
