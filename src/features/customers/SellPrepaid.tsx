/**
 * Sell Package / Sell Membership on the customer page, beside Book and New Sale (Release 3.1, part E): Quick Sale
 * opens with the customer and the right list (`sell=package` or `sell=membership`). A package or membership needs the
 * customer's phone first, for the WhatsApp reminders (H 28): without one, the page says so and offers Edit.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useLocked } from '@/features/plan/locks';
import { useMemberships, usePackages, type Branches } from '@/features/prepaid/api';
import { can } from '@/lib/permissions';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, Text } from '@/ui';

export type SellKind = 'package' | 'membership';

const atBranch = (x: Branches, branchId: string) =>
  x.all_branches || x.branch_ids.includes(branchId);

/** Where a Sell button goes: Quick Sale with the customer and the list; or first the phone, when she has none. */
export function sellTarget(
  customer: { id: string; name: string; phone: string | null },
  kind: SellKind,
) {
  if (!customer.phone?.trim()) return { needPhone: true as const };
  return {
    needPhone: false as const,
    href: {
      pathname: '/sale' as const,
      params: { customer: customer.id, customerName: customer.name, sell: kind },
    },
  };
}

/** What this login can sell upfront here. */
export function usePrepaidOnSale(): { packages: boolean; memberships: boolean } {
  const { business, branch, role, rules } = useWorkspace();
  const allowed = can(role, 'sell', rules);
  const packages = (usePackages(business.id).data ?? []).some((k) => atBranch(k, branch.id));
  const memberships = (useMemberships(business.id).data ?? []).some((m) => atBranch(m, branch.id));
  const locked = useLocked();
  return { packages: allowed && packages && !locked('packages'), memberships: allowed && memberships && !locked('memberships') };
}

/** The buttons (each only when something is on sale at this branch), for who may sell. */
export function SellPrepaidButtons({
  customer,
  onNeedPhone,
}: {
  customer: { id: string; name: string; phone: string | null };
  onNeedPhone: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const { packages, memberships } = usePrepaidOnSale();
  const sell = (kind: SellKind) => {
    const to = sellTarget(customer, kind);
    if (to.needPhone) onNeedPhone();
    else router.push(to.href);
  };
  return (
    <>
      {packages ? (
        <Button
          label={t('prepaid.checkout.sellPackage')}
          icon="package"
          variant="secondary"
          size="md"
          onPress={() => sell('package')}
          testID="customer-sell-package"
        />
      ) : null}
      {memberships ? (
        <Button
          label={t('prepaid.checkout.sellMembership')}
          icon="repeat"
          variant="secondary"
          size="md"
          onPress={() => sell('membership')}
          testID="customer-sell-membership"
        />
      ) : null}
    </>
  );
}

/** "Add a phone number first: …", with Edit for who may edit customers. */
export function PhoneRequired({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const { role } = useWorkspace();
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: semantic.warning.surface,
          borderColor: semantic.warning.border,
          borderRadius: theme.radius.md,
        },
      ]}
      accessibilityRole="alert"
      testID="customer-phone-required"
    >
      <Text weight="medium">{t('prepaid.phoneRequired')}</Text>
      {can(role, 'manageCustomers') ? (
        <View style={styles.row}>
          <Button
            label={t('common.edit')}
            icon="pencil"
            size="sm"
            variant="secondary"
            onPress={() => router.push({ pathname: '/customers/form', params: { id: customerId } })}
            testID="customer-phone-required-edit"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, padding: spacing.md, borderWidth: 1 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
