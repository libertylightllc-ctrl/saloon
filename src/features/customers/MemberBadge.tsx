import { useTranslation } from 'react-i18next';

import { useDates } from '@/lib/useDates';
import { StatusPill } from '@/ui';

import { memberBadge, type MemberStatus } from './memberTone';

/**
 * Green "Member" while the membership is Active; otherwise its state in words and colour ("Due Soon", "Grace Period",
 * "Paused"), or a travel pause's grey "Paused Until 10 Jan" (H 30). Nothing for a customer without a membership.
 * testID member-badge-<state>.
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
    look.label === 'prepaid.common.pausedUntil'
      ? t(look.label, { date: dates.day(look.date ?? '', 'd MMM') })
      : t(look.label);
  return (
    <StatusPill
      tone={look.tone}
      label={label}
      compact={compact}
      accessibilityLabel={
        look.label === 'customers.member'
          ? `${label}, ${t(look.stateKey)}`
          : `${t('customers.member')}, ${label}`
      }
      testID={`member-badge-${status.state}`}
    />
  );
}
