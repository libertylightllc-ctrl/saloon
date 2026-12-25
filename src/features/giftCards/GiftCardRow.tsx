import { useRouter } from 'expo-router';
import { saleTitle } from '@/features/sales/saleNumber';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { businessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { phoneInLine } from '@/lib/phone';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Button, ListRow, StatusPill, Text, Thumb } from '@/ui';

import { GiftCardActions } from './GiftCardActions';
import { isExpired, type GiftCard, type GiftCardUse } from './list';

/**
 * One gift card: its code, customer, what is left and when it was sold (or brought in, with its old code); Uses opens its history, each line a link to
 * its sale (with the receipt number) for those who may open sales.
 */
export function GiftCardRow({
  card,
  timeZone,
  canOpenSales,
}: {
  card: GiftCard;
  timeZone: string;
  canOpenSales: boolean;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const [open, setOpen] = useState(false);
  const day = (at: string) => dates.at(at, timeZone, 'd MMM yyyy');
  const customer = card.customer
    ? [card.customer.name, phoneInLine(card.customer.phone, business.country_code)].filter(Boolean).join(' · ')
    : t('giftCards.noCustomer');

  return (
    <ListRow
      testID={`gift-card-${card.code}`}
      leading={<Thumb icon="creditCard" size={44} />}
      title={card.code}
      meta={[
        customer,
        ...(card.to
          ? [
              card.from
                ? t('giftCards.giftFrom', { to: card.to, from: card.from })
                : t('giftCards.gift', { to: card.to }),
            ]
          : []),
        {
          text: t('giftCards.balanceOf', {
            balance: formatMoney(card.balance_minor),
            initial: formatMoney(card.initial_minor),
          }),
          tone: 'primary',
        },
        t(card.imported ? 'openingBalance.broughtIn' : 'giftCards.soldOn', { date: day(card.created_at) }),
        ...(card.old_code ? [t('openingBalance.oldCode', { code: card.old_code })] : []),
        ...(card.expires_on
          ? [t('prepaid.common.validUntil', { date: dates.day(card.expires_on, 'd MMM yyyy') })]
          : []),
      ]}
      badges={
        card.cancelled ? (
          <StatusPill status="cancelled" />
        ) : card.balance_minor > 0 && isExpired(card, businessDate(new Date(), timeZone)) ? (
          <StatusPill status="expired" />
        ) : undefined
      }
      footer={
        <View style={styles.footer}>
          <GiftCardActions card={card} />
          {card.uses.length ? (
            <View style={styles.toggle}>
              <Button
                label={t('giftCards.uses')}
                icon="chevronDown"
                variant="ghost"
                size="sm"
                onPress={() => setOpen((o) => !o)}
                testID={`gift-card-uses-${card.code}`}
              />
            </View>
          ) : null}
            {card.uses.length && open ? (
              <View style={styles.uses} testID={`gift-card-history-${card.code}`}>
                {card.uses.map((use) => (
                  <UseLine
                    key={use.id}
                    use={use}
                    date={day(use.created_at)}
                    canOpenSales={canOpenSales}
                  />
                ))}
              </View>
            ) : null}
          </View>
      }
    />
  );
}

function UseLine({
  use,
  date,
  canOpenSales,
}: {
  use: GiftCardUse;
  date: string;
  canOpenSales: boolean;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const amount = formatMoney(use.amount_minor);
  const words =
    use.kind === 'used'
      ? t('giftCards.used', { amount, date })
      : use.kind === 'cancelled'
        ? t('openingBalance.cancelledUse', { amount, date })
        : t('giftCards.putBack', { amount, date });
  const receipt = use.sale
    ? saleTitle(use.sale, t)
    : null;
  const saleId = canOpenSales ? use.sale_id : null;
  const text = (
    <>
      <Text variant="small">{words}</Text>
      {receipt ? (
        <Text variant="small" color={saleId ? 'primaryText' : 'textSecondary'} tabular>
          {receipt}
        </Text>
      ) : null}
    </>
  );
  if (!saleId)
    return (
      <View style={styles.use} testID={`gift-card-use-${use.id}`}>
        {text}
      </View>
    );
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/sales/[id]', params: { id: saleId } })}
      accessibilityRole="link"
      accessibilityLabel={[words, receipt].filter(Boolean).join(', ')}
      style={({ pressed }) => [
        styles.use,
        { borderRadius: theme.radius.sm },
        pressed && styles.pressed,
      ]}
      testID={`gift-card-use-${use.id}`}
    >
      {text}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  footer: { flex: 1, gap: spacing.xs },
  toggle: { flexDirection: 'row' },
  uses: { gap: spacing.xs, paddingStart: spacing.sm },
  use: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  pressed: { opacity: 0.7 },
});
