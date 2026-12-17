/**
 * Quick sale: "Sell Package" and "Sell Membership" (Release 3), beside "Custom Item". Each opens the list on sale at
 * this branch; a tap puts it on the sale (one a line, to a named customer, chosen at checkout).
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { useMemberships, usePackages, type Branches } from '@/features/prepaid/api';
import { useBenefitLabel } from '@/features/prepaid/MembershipsScreen';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, ListRow, Text } from '@/ui';

import type { BasketLine } from './basket';
import { membershipParts, packageParts } from './prepaidParts';

const atBranch = (x: Branches, branchId: string) => x.all_branches || x.branch_ids.includes(branchId);

export function SellPrepaid({ tileStyle, onAdd }: { tileStyle: StyleProp<ViewStyle>; onAdd: (line: BasketLine) => void }) {
  const { t } = useTranslation();
  const { business, branch } = useWorkspace();
  const catalog = useCatalog(business.id);
  const packages = (usePackages(business.id).data ?? []).filter((k) => atBranch(k, branch.id));
  const memberships = (useMemberships(business.id).data ?? []).filter((m) => atBranch(m, branch.id));
  const benefit = useBenefitLabel();
  const [open, setOpen] = useState<'package' | 'membership' | null>(null);
  const services = catalog.data?.services ?? [];
  const name = (id: string) => services.find((s) => s.id === id)?.name ?? '';
  const add = (line: BasketLine) => {
    onAdd(line);
    setOpen(null);
  };

  return (
    <>
      {packages.length ? (
        <Card variant="outlined" padding={spacing.md} style={tileStyle}>
          <Button label={t('prepaid.checkout.sellPackage')} icon="package" variant="ghost" size="md" onPress={() => setOpen('package')} testID="sell-package" />
        </Card>
      ) : null}
      {memberships.length ? (
        <Card variant="outlined" padding={spacing.md} style={tileStyle}>
          <Button label={t('prepaid.checkout.sellMembership')} icon="repeat" variant="ghost" size="md" onPress={() => setOpen('membership')} testID="sell-membership" />
        </Card>
      ) : null}
      <BottomSheet
        open={open !== null}
        onClose={() => setOpen(null)}
        title={open === 'membership' ? t('prepaid.checkout.sellMembership') : t('prepaid.checkout.sellPackage')}
      >
        <View style={styles.list}>
          {open === 'package'
            ? packages.map((k) => (
                <ListRow
                  key={k.id}
                  title={k.name}
                  meta={[k.items.map((i) => `${name(i.service_id)} × ${i.sessions}`).join(' · ')]}
                  trailing={<Text variant="bodyStrong">{formatMoney(k.price_minor)}</Text>}
                  onPress={() =>
                    add({
                      key: `package-${k.id}-${Date.now()}`,
                      kind: 'package',
                      packageId: k.id,
                      name: k.name,
                      unitPriceMinor: k.price_minor,
                      qty: 1,
                      parts: packageParts(k, services),
                    })
                  }
                  testID={`sell-package-${k.name}`}
                />
              ))
            : null}
          {open === 'membership'
            ? memberships.map((m) => (
                <ListRow
                  key={m.id}
                  title={m.name}
                  meta={[benefit(m)]}
                  trailing={<Text variant="bodyStrong">{formatMoney(m.monthly_price_minor)}</Text>}
                  onPress={() =>
                    add({
                      key: `membership-new-${m.id}-${Date.now()}`,
                      kind: 'membership',
                      membershipId: m.id,
                      name: m.name,
                      unitPriceMinor: m.monthly_price_minor,
                      qty: 1,
                      parts: membershipParts(m, services),
                    })
                  }
                  testID={`sell-membership-${m.name}`}
                />
              ))
            : null}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
});
