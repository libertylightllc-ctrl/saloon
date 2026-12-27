import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { Card, StatusPill, Text } from '@/ui';

import { useCustomerFlags, type CustomerFlag } from './flags';

/** "Deposit Required" in amber and "Blocked Online" in red beside a customer's name; nothing for most customers. */
export function FlagBadges({ flags }: { flags: readonly CustomerFlag[] | null | undefined }) {
  const { t } = useTranslation();
  return (
    <>
      {(flags ?? []).map((f) => (
        <StatusPill
          key={f.kind}
          tone={f.kind === 'blocked' ? 'error' : 'warning'}
          label={t(f.kind === 'blocked' ? 'flags.blockedShort' : 'flags.deposit')}
          accessibilityLabel={t(`flags.${f.kind}`)}
          testID={`flag-${f.kind}`}
        />
      ))}
    </>
  );
}

/** While the team makes a booking for a customer marked "Deposit Required". */
export function DepositNote({ customerId }: { customerId: string | null | undefined }) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const flags = useCustomerFlags(branch.id, [customerId]).get(customerId ?? '');
  if (!flags?.some((f) => f.kind === 'deposit')) return null;
  return (
    <Card variant="tinted" testID="deposit-note">
      <Text>{t('flags.bookNote')}</Text>
    </Card>
  );
}
