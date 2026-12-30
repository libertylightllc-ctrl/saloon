/**
 * Parts of checkout (Release 3.1, brief part E and H 28): who served or sold, the note under the total (it follows the
 * payment method: only cash moves the drawer's expected cash), and the phone a package or a new membership needs.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { Employee } from '@/features/queue/api';
import type { PaymentMethod } from '@/features/sales/api';
import { AddTeam } from '@/features/staff/AddTeam';
import { offersTeam } from '@/features/staff/offersTeam';
import { formatMoney, sum, type Minor } from '@/lib/money';
import { spacing, useTheme, useThemeMode } from '@/theme';
import { Button, Card, Chip, Icon, MoneyInput, Text } from '@/ui';

import { noteKey } from './checkoutRules';

export type Method = PaymentMethod | 'split';
const METHODS = [
  { key: 'cash', icon: 'banknote' },
  { key: 'card', icon: 'creditCard' },
  { key: 'wallet', icon: 'wallet' },
] as const;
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
  const { colors, radius } = useTheme();
  const paid = sum(Object.values(split).map((v) => v ?? 0));
  const splitting = method === 'split';
  return (
    <View style={styles.section}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex}>
          {t('sale.payment')}
        </Text>
        <Button
          label={t(splitting ? 'sale.payOneWay' : 'sale.splitPayment')}
          variant="ghost"
          size="sm"
          onPress={() => onMethod(splitting ? 'cash' : 'split')}
          testID="pay-split"
        />
      </View>
      <View style={styles.tiles} accessibilityRole="tablist">
        {METHODS.map(({ key, icon }) => {
          const chosen = method === key;
          return (
            <Pressable
              key={key}
              onPress={() => onMethod(key)}
              accessibilityRole="tab"
              aria-selected={chosen}
              accessibilityLabel={t(`sale.methods.${key}`)}
              testID={`pay-${key}`}
              style={({ pressed }) => [
                styles.tile,
                { borderRadius: radius.md, borderColor: chosen ? colors.primary500 : colors.fieldLine, backgroundColor: chosen ? colors.primary50 : colors.surface },
                pressed && styles.pressed,
              ]}
            >
              <Icon name={icon} size={22} color={chosen ? colors.primaryText : colors.text} />
              <Text variant="small" weight="semibold" align="center" color={chosen ? 'primaryText' : 'text'}>
                {t(`sale.methods.${key}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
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

/** The staff chips: "Barber" / "Stylist", or "Sold By" for a basket of only packages and memberships. */
export function CheckoutStaff({
  label,
  people,
  selected,
  locked,
  onSelect,
  team,
  onLeave,
}: {
  label: string;
  people: Pick<Employee, 'id' | 'full_name'>[];
  selected: string | null;
  /** A stylist sells in their own name only. */
  locked: boolean;
  onSelect: (id: string | null) => void;
  /** Everybody in the branch; undefined while they load. */
  team: readonly unknown[] | undefined;
  onLeave?: () => void;
}) {
  const { role } = useWorkspace();
  // Nobody to pick, as in a new salon: no title over an empty space.
  if (people.length === 0 && !offersTeam(role, team)) return null;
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
        <AddTeam people={team} onLeave={onLeave} />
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
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  tile: { flex: 1, minHeight: 72, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 4, paddingVertical: spacing.sm },
  pressed: { opacity: 0.7 },
});
