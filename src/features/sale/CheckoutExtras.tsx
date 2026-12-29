/**
 * Discount, tip and gift card at checkout (redesign, step 3): a chip for each, its field opens under the chips, and the
 * chip then says the amount. What must be answered (the discount's reason) always shows.
 */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useTerms } from '@/features/mode/useTerms';
import type { GiftCardBalance } from '@/features/sales/api';
import { formatAmount, formatBps, percentOf, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { Chip, MoneyInput, TextField } from '@/ui';

import { GiftCardPay } from './GiftCardPay';

type Extra = 'discount' | 'tip' | 'giftCard';
const PERCENTS = [500, 1000, 1500, 2000];

export function CheckoutExtras(p: {
  discount: Minor | null;
  onDiscount: (v: Minor | null) => void;
  /** What a percentage is taken of: the bill without the travel fee and the lines' own discounts. */
  discountOf: Minor;
  discountHint?: string;
  /** Undefined on a basket of only packages and memberships: no tip. */
  tip?: Minor | null;
  onTip: (v: Minor | null) => void;
  /** A bather and a groomer: who the tip is for is chosen below it. */
  tipShared: boolean;
  /** Undefined: not needed. */
  reason?: string;
  onReason: (v: string) => void;
  limit: number | string;
  /** False: this bill cannot be paid with a gift card (it sells one, or nothing is left to pay). */
  giftCards: boolean;
  giftCard: GiftCardBalance | null;
  onGiftCard: (card: GiftCardBalance | null) => void;
  giftCardApplied: Minor;
  /** Who the tip is for. */
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const [open, setOpen] = useState<readonly Extra[]>([]);
  // MoneyInput keeps what is typed; a percentage chosen puts a new amount in it.
  const [filled, setFilled] = useState(0);
  const isOpen = (key: Extra) => open.includes(key);
  const toggle = (key: Extra) => setOpen((all) => (all.includes(key) ? all.filter((k) => k !== key) : [...all, key]));
  const chip = (key: Extra, name: string, amount: Minor | null, testID: string) => (
    <Chip
      icon={isOpen(key) ? 'chevronDown' : amount ? 'pencil' : 'plus'}
      label={amount ? `${name} ${formatAmount(amount)}` : name}
      selected={isOpen(key) || Boolean(amount)}
      onPress={() => toggle(key)}
      testID={testID}
    />
  );
  return (
    <>
      <View style={styles.chips}>
        {chip('discount', t('sale.discount'), p.discount, 'add-discount')}
        {p.tip === undefined ? null : chip('tip', t('sale.tip'), p.tip, 'add-tip')}
        {p.giftCards ? chip('giftCard', t('giftCard.name'), p.giftCard ? p.giftCardApplied : null, 'add-gift-card') : null}
      </View>
      {isOpen('discount') ? (
        <View style={styles.field}>
          <MoneyInput key={filled} label={t('sale.discount')} value={p.discount} onChange={p.onDiscount} hint={p.discountHint} testID="discount" />
          {p.discountOf > 0 ? (
            <View style={styles.chips}>
              {PERCENTS.map((bps) => {
                const amount = percentOf(p.discountOf, bps);
                return (
                  <Chip
                    key={bps}
                    label={formatBps(bps)}
                    selected={p.discount === amount}
                    onPress={() => {
                      p.onDiscount(amount);
                      setFilled((n) => n + 1);
                    }}
                    testID={`discount-${bps / 100}`}
                  />
                );
              })}
            </View>
          ) : null}
        </View>
      ) : null}
      {p.reason === undefined ? null : (
        <TextField
          label={t('sale.discountReason', { limit: p.limit })}
          hint={isOpen('discount') ? t('sale.reasonKept') : (p.discountHint ?? t('sale.reasonKept'))}
          value={p.reason}
          onChangeText={p.onReason}
          maxLength={200}
          testID="discount-reason"
        />
      )}
      {p.tip !== undefined && isOpen('tip') ? (
        <MoneyInput
          label={t('sale.tip')}
          hint={p.tipShared ? t('pets.sale.tipHint') : t('sale.tipHint', { staff: terms.staff.toLocaleLowerCase() })}
          value={p.tip}
          onChange={p.onTip}
          testID="tip"
        />
      ) : null}
      {p.children}
      {p.giftCards && (isOpen('giftCard') || p.giftCard) ? <GiftCardPay card={p.giftCard} onCard={p.onGiftCard} applied={p.giftCardApplied} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  field: { gap: spacing.sm },
});
