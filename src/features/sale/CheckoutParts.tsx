/**
 * Parts of checkout (Release 3.1, brief part E and H 28): who served or sold, the note under the total (it follows the
 * payment method: only cash moves the drawer's expected cash), and the phone a package or a new membership needs.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useTerms } from '@/features/mode/useTerms';
import type { Employee } from '@/features/queue/api';
import type { PaymentMethod } from '@/features/sales/api';
import { formatMoney, sum, type Minor } from '@/lib/money';
import { spacing, useTheme, useThemeMode } from '@/theme';
import { Button, Card, Chip, Icon, MoneyInput, SegmentTabs, Text, TextField } from '@/ui';

import { noteKey } from './checkoutRules';

export type Method = PaymentMethod | 'split';
const METHODS: Method[] = ['cash', 'card', 'wallet', 'split'];
type Split = Record<PaymentMethod, Minor | null>;

/** How it is paid: cash, card, wallet, or split over them (the parts must add up to what is due). */
export function PaymentChoice({
  method,
  onMethod,
  split,
  onSplit,
  due,
  paymentOk,
}: {
  method: Method;
  onMethod: (m: Method) => void;
  split: Split;
  onSplit: (update: (s: Split) => Split) => void;
  due: Minor;
  paymentOk: boolean;
}) {
  const { t } = useTranslation();
  const paid = sum(Object.values(split).map((v) => v ?? 0));
  return (
    <View style={styles.section}>
      <Text variant="bodyStrong">{t('sale.payment')}</Text>
      <SegmentTabs<Method>
        items={METHODS.map((key) => ({ key, label: t(`sale.methods.${key}`) }))}
        value={method}
        onChange={onMethod}
        testID="pay"
      />
      {method === 'split' ? (
        <>
          {(['cash', 'card', 'wallet'] as const).map((m) => (
            <MoneyInput
              key={m}
              label={t(`sale.methods.${m}`)}
              value={split[m]}
              onChange={(v) => onSplit((s) => ({ ...s, [m]: v }))}
              testID={`split-${m}`}
            />
          ))}
          <Text
            variant="small"
            color={paymentOk ? 'textSecondary' : 'primaryText'}
            testID="split-remaining"
          >
            {t('sale.splitRemaining', { amount: formatMoney(due - paid) })}
          </Text>
        </>
      ) : null}
    </View>
  );
}

/**
 * The bill's discount and the tip side by side (no tip on a basket of only packages and memberships: `tip`
 * undefined), and the discount's reason when it goes past the limit (`reason` undefined: not needed).
 */
export function DiscountTip(p: {
  discount: Minor | null;
  onDiscount: (v: Minor | null) => void;
  discountHint?: string;
  tip?: Minor | null;
  onTip: (v: Minor | null) => void;
  /** A bather and a groomer: who the tip is for is chosen below it. */
  tipShared: boolean;
  reason?: string;
  onReason: (v: string) => void;
  limit: number | string;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  return (
    <>
      <View style={styles.pair}>
        <View style={styles.flex}>
          <MoneyInput
            label={t('sale.discount')}
            value={p.discount}
            onChange={p.onDiscount}
            hint={p.discountHint}
            testID="discount"
          />
        </View>
        {p.tip === undefined ? null : (
          <View style={styles.flex}>
            <MoneyInput
              label={t('sale.tip')}
              hint={p.tipShared ? t('pets.sale.tipHint') : t('sale.tipHint', { staff: terms.staff.toLocaleLowerCase() })}
              value={p.tip}
              onChange={p.onTip}
              testID="tip"
            />
          </View>
        )}
      </View>
      {p.reason === undefined ? null : (
        <TextField
          label={t('sale.discountReason', { limit: p.limit })}
          hint={t('sale.reasonKept')}
          value={p.reason}
          onChangeText={p.onReason}
          maxLength={200}
          testID="discount-reason"
        />
      )}
    </>
  );
}

/** The staff chips: "Barber" / "Stylist", or "Sold By" for a basket of only packages and memberships. */
export function CheckoutStaff({
  label,
  people,
  selected,
  locked,
  onSelect,
}: {
  label: string;
  people: Pick<Employee, 'id' | 'full_name'>[];
  selected: string | null;
  /** A stylist sells in their own name only. */
  locked: boolean;
  onSelect: (id: string | null) => void;
}) {
  return (
    <View style={styles.section}>
      <Text variant="bodyStrong" testID="checkout-staff-label">
        {label}
      </Text>
      <View style={styles.wrap}>
        {people.map((person) => (
          <Chip
            key={person.id}
            label={person.full_name}
            selected={person.id === selected || locked}
            onPress={() => {
              if (!locked) onSelect(person.id === selected ? null : person.id);
            }}
            testID={`checkout-staff-${person.full_name}`}
          />
        ))}
      </View>
    </View>
  );
}

/** "Saving updates expected cash…" when cash is taken, else "Saving records the payment… Expected cash doesn't change." */
export function CheckoutNote({
  method,
  split,
  due,
  staff,
  stock,
  cashStays,
}: {
  method: Method;
  split: Partial<Record<PaymentMethod, Minor | null>>;
  due: Minor;
  cashStays?: boolean;
  /** Whose commission the sale records, or null. */
  staff: string | null;
  stock: string;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const key = noteKey({ method, split, due, staff: staff !== null, cashStays });
  return (
    <Card variant="tinted" style={styles.note}>
      <Icon name="alert" size={18} color={theme.colors.primary500} />
      <Text variant="small" color="textOnTint" style={styles.flex} testID="checkout-note">
        {t(key, { staff: staff ?? '', stock: stock || t('sale.noStock') })}
      </Text>
    </Card>
  );
}

/** A package or a new membership for a customer without a phone: say so, and open their record to add one. */
export function PhoneRequired({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { mode } = useThemeMode();
  return (
    <View style={styles.section} testID="phone-required">
      <Text variant="small" color="primaryText">
        {t('prepaid.phoneRequired')}
      </Text>
      <Button
        label={t('customers.editTitle', { context: mode })}
        icon="phone"
        variant="secondary"
        size="md"
        onPress={() => router.push({ pathname: '/customers/form', params: { id: customerId } })}
        testID="phone-required-edit"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  note: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  pair: { flexDirection: 'row', gap: spacing.md },
});
