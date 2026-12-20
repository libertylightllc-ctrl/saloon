import { useTranslation } from 'react-i18next';

import { useDates } from '@/lib/useDates';
import { StatusPill } from '@/ui';

import { memberBadge, type MemberStatus } from './memberTone';

/**
 * "Member" in the colour of the membership's state, or a travel pause's grey "Paused Until 10 Jan" (H 30). Nothing for
 * a customer without a membership. testID member-badge-<state>.
 */
export function MemberBadge({
  status,
  compact,
}: {
  status: Pick<MemberStatus, 'state' | 'held_until'> | null | undefined;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  if (!status) return null;
  const look = memberBadge(status);
  const label =
    look.label === 'customers.member'
      ? t('customers.member')
      : t('prepaid.common.pausedUntil', { date: dates.day(look.date ?? '', 'd MMM') });
  return (
    <StatusPill
      tone={look.tone}
      label={label}
      compact={compact}
      accessibilityLabel={
        look.label === 'customers.member' ? `${label}, ${t(look.stateKey)}` : label
      }
      testID={`member-badge-${status.state}`}
    />
  );
}
