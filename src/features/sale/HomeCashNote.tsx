/** Cash of a home visit (Release 4): who it stays with until it is handed in, or already in the drawer. */
import { useTranslation } from 'react-i18next';

import { useTerms } from '@/features/mode/useTerms';
import { formatMoney, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Card, SwitchRow, Text } from '@/ui';

export function HomeCashNote({
  amount,
  stylist,
  inDrawer,
  onInDrawer,
}: {
  amount: Minor;
  stylist: string | null;
  inDrawer: boolean;
  /** The front desk only: a stylist's own cash is always with them. */
  onInDrawer?: (value: boolean) => void;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  return (
    <Card variant="outlined" style={{ gap: spacing.sm }} testID="home-cash">
      {inDrawer ? null : (
        <Text variant="small">
          {t('homeVisits.pay.staysWith', {
            name: stylist ?? terms.staff,
            amount: formatMoney(amount),
          })}
        </Text>
      )}
      {onInDrawer ? (
        <SwitchRow
          label={t('homeVisits.pay.inDrawer')}
          hint={t('homeVisits.pay.inDrawerHint')}
          value={inDrawer}
          onChange={onInDrawer}
          testID="cash-in-drawer"
        />
      ) : null}
    </Card>
  );
}
