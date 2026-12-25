/**
 * Quick Sale's "Packages & Memberships" tab (Release 3.1, brief part E): each package and membership on sale at this
 * branch as a tile with what it gives and its price (a membership's joining fee too); a tap puts it on the sale, one a
 * line, to a named customer chosen at checkout.
 */
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { keys } from '@/features/live/useLiveSync';
import { useLocked } from '@/features/plan/locks';
import { useMemberships, usePackages, type Branches } from '@/features/prepaid/api';
import { useBenefitLabel } from '@/features/prepaid/MembershipsScreen';
import { sessionsText } from '@/features/prepaid/sessionsText';
import { formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';
import { supabase } from '@/lib/supabase';
import { spacing } from '@/theme';
import { Button, Card, SectionHeader, Text, Thumb, type IconName } from '@/ui';

import type { BasketLine } from './basket';
import { membershipParts, packageParts } from './prepaidParts';

const atBranch = (x: Branches, branchId: string) =>
  x.all_branches || x.branch_ids.includes(branchId);

/** Each membership plan's joining fee (H 31), charged with a new membership's first month. */
function useJoiningFees(businessId: string) {
  return useQuery({
    queryKey: [...keys.prepaid(businessId), 'joining-fees'],
    queryFn: async (): Promise<Map<string, number>> => {
      const { data, error } = await supabase
        .from('memberships')
        .select('id, joining_fee_minor')
        .eq('business_id', businessId)
        .eq('status', 'active');
      if (error) throw error;
      return new Map(
        data
          .filter((m) => m.joining_fee_minor !== null)
          .map((m) => [m.id, Number(m.joining_fee_minor)]),
      );
    },
  });
}

/** The packages and memberships on sale at this branch (whether the tab shows at all). */
export function usePrepaidOnSale() {
  const { business, branch } = useWorkspace();
  // Not in Starter: nothing new is sold; what customers have is used at checkout as before.
  const locked = useLocked();
  const packages = (usePackages(business.id).data ?? []).filter(
    (k) => !locked('packages') && atBranch(k, branch.id),
  );
  const memberships = (useMemberships(business.id).data ?? []).filter(
    (m) => !locked('memberships') && atBranch(m, branch.id),
  );
  return { packages, memberships, any: packages.length + memberships.length > 0 };
}

function Tile({
  icon,
  index,
  name,
  meta,
  price,
  width,
  onAdd,
  testID,
}: {
  icon: IconName;
  index: number;
  name: string;
  meta: string[];
  price: number;
  width?: number;
  onAdd: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <Card
      variant="outlined"
      padding={spacing.md}
      style={[styles.tile, width ? { flexBasis: width, flexGrow: 0, width } : null]}
    >
      <View style={styles.top}>
        <Thumb icon={icon} index={index} size={44} />
        <Text variant="bodyStrong" weight="semibold" style={styles.flex}>
          {name}
        </Text>
      </View>
      {meta.map((m) => (
        <Text key={m} variant="small" color="textSecondary">
          {m}
        </Text>
      ))}
      <View style={styles.foot}>
        <Text variant="h4" weight="bold" tabular numberOfLines={1}>
          {formatMoney(price)}
        </Text>
        <Button
          label={t('common.add')}
          icon="plus"
          variant="secondary"
          size="md"
          onPress={onAdd}
          testID={testID}
        />
      </View>
    </Card>
  );
}

export function SellPrepaid({
  width,
  onAdd,
}: {
  width?: number;
  onAdd: (line: BasketLine) => void;
}) {
  const { t, i18n } = useTranslation();
  const { business } = useWorkspace();
  const catalog = useCatalog(business.id);
  const fees = useJoiningFees(business.id).data;
  const { packages, memberships } = usePrepaidOnSale();
  const benefit = useBenefitLabel();
  const services = catalog.data?.services ?? [];
  const name = (id: string) => services.find((s) => s.id === id)?.name ?? '';

  return (
    <View style={styles.body} testID="sale-prepaid">
      {packages.length ? (
        <>
          <SectionHeader title={t('prepaid.packages.title')} />
          <View style={styles.grid}>
            {packages.map((k, i) => (
              <Tile
                key={k.id}
                icon="package"
                index={i}
                name={k.name}
                meta={[k.items.map((x) => sessionsText(name(x.service_id), x, t)).join(' · ')]}
                price={k.price_minor}
                width={width}
                onAdd={() =>
                  onAdd({
                    key: `package-${k.id}-${Date.now()}`,
                    kind: 'package',
                    packageId: k.id,
                    atHome: k.at_home !== false,
                    name: k.name,
                    unitPriceMinor: k.price_minor,
                    qty: 1,
                    parts: packageParts(k, services),
                  })
                }
                testID={`sell-package-${k.name}`}
              />
            ))}
          </View>
        </>
      ) : null}
      {memberships.length ? (
        <>
          <SectionHeader title={t('prepaid.memberships.title')} />
          <View style={styles.grid}>
            {memberships.map((m, i) => {
              const fee = fees?.get(m.id) ?? null;
              return (
                <Tile
                  key={m.id}
                  icon="repeat"
                  index={i + packages.length}
                  name={m.name}
                  meta={[
                    benefit(m),
                    ...(fee
                      ? [labelled(t('prepaid.receipt.joiningFee'), formatMoney(fee), i18n.language)]
                      : []),
                  ]}
                  price={m.monthly_price_minor}
                  width={width}
                  onAdd={() =>
                    onAdd({
                      key: `membership-new-${m.id}-${Date.now()}`,
                      kind: 'membership',
                      membershipId: m.id,
                      name: m.name,
                      unitPriceMinor: m.monthly_price_minor,
                      qty: 1,
                      parts: membershipParts(m, services),
                      joiningFeeMinor: fee,
                    })
                  }
                  testID={`sell-membership-${m.name}`}
                />
              );
            })}
          </View>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  body: { gap: spacing.md },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  tile: { flexBasis: '46%', flexGrow: 1, gap: spacing.sm },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  foot: { marginTop: 'auto', gap: spacing.sm },
});
