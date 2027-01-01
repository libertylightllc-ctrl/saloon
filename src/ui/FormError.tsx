import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CurrencyCode } from '@/lib/currencies';
import { errorCode, errorDetail } from '@/lib/errors';
import { formatMoney } from '@/lib/money';
import { semantic, spacing, useTheme } from '@/theme';

import { Icon } from './Icon';
import { Text } from './Text';

/** What went wrong and what to do, from an error thrown by an RPC, Auth or an Edge Function. `values` fills the
 *  message's {{…}} when the screen knows them (a membership's visits a day, the date a pause ends). */
export function FormError({
  error,
  testID,
  values,
  currency,
}: {
  error: unknown;
  testID?: string;
  values?: Record<string, string | number>;
  /** For amounts in the message on pages outside a salon's login (the booking page). */
  currency?: CurrencyCode;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  if (!error) return null;
  const code = errorCode(error);
  const detail = errorDetail(error);
  const message = t(`errors.${code}`, values ?? {});
  // "Not enough stock: Beard Color 20 ml"; "… Cash in the drawer: AED 60.00." (the drawer's minor units).
  const extra =
    code === 'insufficient_stock' && detail
      ? detail
      : (code === 'not_enough_cash' || code === 'not_enough_cash_to_cancel') && detail && /^\d+$/.test(detail)
        ? t('errors.cashInDrawer', { amount: formatMoney(Number(detail)) })
        : // A wrong manager-approval PIN: the tries left before it locks.
          code === 'wrong_pin' && detail && /^\d+$/.test(detail)
          ? t('errors.triesLeft', { count: Number(detail) })
          : // A home visit below the area's smallest order.
            code === 'min_order' && detail && /^\d+$/.test(detail)
            ? t('errors.minOrderIs', { amount: formatMoney(Number(detail), currency) })
            : // Cancel Balance: the most that can be given back.
              code === 'too_much_given_back' && detail && /^\d+$/.test(detail)
              ? t('errors.mostBackIs', { amount: formatMoney(Number(detail)) })
              : null;
  return (
    <View
      testID={testID ?? 'form-error'}
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
      style={[
        styles.box,
        { backgroundColor: semantic.error.surface, borderRadius: theme.radius.md },
      ]}
    >
      <Icon name="alert" size={18} color={semantic.error.pressed} />
      <Text variant="small" style={[styles.text, { color: semantic.error.pressed }]}>
        {extra ? `${message} ${extra}` : message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, padding: spacing.md },
  text: { flex: 1 },
});
