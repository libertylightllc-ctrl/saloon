/**
 * Paying part of the bill with a gift card (brief B10): type its code, see what is left on it, and it takes off up to
 * what is still to pay. A code from another app finds the card too (Release 5B). The server checks the code and balance again when the sale is saved.
 */
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { giftCardBalance, type GiftCardBalance } from '@/features/sales/api';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField } from '@/ui';

export function GiftCardPay({
  card,
  onCard,
  applied,
}: {
  card: GiftCardBalance | null;
  onCard: (card: GiftCardBalance | null) => void;
  /** What it takes off this bill. */
  applied: number;
}) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const dates = useDates();
  const [code, setCode] = useState('');
  const check = useMutation({ mutationFn: (c: string) => giftCardBalance(branch.id, c) });

  if (card) {
    return (
      <View style={styles.row} testID="gift-card-applied">
        <Text variant="small" color="textSecondary" style={styles.flex}>
          {t('giftCard.applied', { code: card.code, amount: formatMoney(applied), rest: formatMoney(card.balance_minor - applied) })}
        </Text>
        <Button label={t('common.remove')} variant="ghost" size="sm" onPress={() => onCard(null)} testID="gift-card-remove" />
      </View>
    );
  }
  return (
    <View style={styles.section}>
      <View style={styles.row}>
        <View style={styles.flex}>
          <TextField
            label={t('giftCard.payWith')}
            autoCapitalize="characters"
            value={code}
            onChangeText={setCode}
            // An old code from another app may be up to 40 characters long.
            maxLength={40}
            testID="gift-card-code"
          />
        </View>
        <Button
          label={t('giftCard.check')}
          variant="secondary"
          size="md"
          disabled={code.trim().length < 4}
          loading={check.isPending}
          onPress={() =>
            check.mutate(code.trim(), {
              onSuccess: (found) => {
                if (found.status === 'active' && found.balance_minor > 0 && !found.expired) {
                  onCard(found);
                  setCode('');
                }
              },
            })
          }
          testID="gift-card-check"
        />
      </View>
      {check.data?.expired && check.data.expires_on && check.data.balance_minor > 0 ? (
        <Text variant="small" color="primaryText" testID="gift-card-expired">
          {t('giftCard.expired', { date: dates.day(check.data.expires_on, 'd MMM yyyy') })}
        </Text>
      ) : check.data && (check.data.status !== 'active' || check.data.balance_minor <= 0) ? (
        <Text variant="small" color="primaryText">
          {t('giftCard.empty')}
        </Text>
      ) : null}
      <FormError error={check.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
});
