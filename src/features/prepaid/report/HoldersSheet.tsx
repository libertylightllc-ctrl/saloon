/**
 * "1 active · 3 sold" on a package or membership, tapped (owner, 23 Dec 2026): who holds it, what each has left, and a
 * way to their page. The whole list with CSV is the Prepaid & Loyalty report.
 */
import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { customerNo } from '@/features/customers/number';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, ListRow, QueryState, Text } from '@/ui';

import type { Prefix } from '../catalog/PrepaidCard';
import { usePrepaidReport } from './api';

export function HoldersSheet({
  prefix,
  item,
  onClose,
}: {
  prefix: Prefix;
  item: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business } = useWorkspace();
  const report = usePrepaidReport(business.id, item !== null);
  const day = (d: string) => dates.day(d, 'd MMM yyyy');
  const go = (href: Href) => {
    onClose();
    router.push(href);
  };
  const rows =
    prefix === 'package'
      ? (report.data?.packages ?? [])
          .filter((k) => k.package_id === item?.id)
          .map((k) => ({
            ...k,
            lines: [
              t('prepaid.common.countLeft', { count: k.left }),
              k.valid_until
                ? t('prepaid.common.validUntil', { date: day(k.valid_until) })
                : t('prepaid.common.noExpiry'),
            ],
          }))
      : (report.data?.memberships ?? [])
          .filter((m) => m.membership_id === item?.id)
          .map((m) => ({
            ...m,
            lines: [
              `${t('prepaid.common.nextPayment')}: ${day(m.due_on)}`,
              ...(m.visits_left === null
                ? []
                : [t('prepaid.common.countLeft', { count: m.visits_left })]),
            ],
          }));
  return (
    <BottomSheet open={item !== null} onClose={onClose} title={item?.name ?? ''}>
      <QueryState query={report}>
        {() => (
          <View style={styles.list} testID={`${prefix}-holders`}>
            {rows.length ? (
              rows.map((h) => (
                <ListRow
                  key={h.id}
                  title={h.number ? `${h.customer} · ${customerNo(h.number)}` : (h.customer ?? '')}
                  meta={[h.lines.join(' · ')]}
                  chevron
                  onPress={() =>
                    go({ pathname: '/customers/[id]', params: { id: h.customer_id ?? '' } } as Href)
                  }
                  testID={`${prefix}-holder-${h.customer}`}
                />
              ))
            ) : (
              <Text color="textSecondary">
                {t(`prepaid.report.empty.${prefix === 'package' ? 'packages' : 'memberships'}`)}
              </Text>
            )}
          </View>
        )}
      </QueryState>
      <Button
        label={t('prepaid.report.open')}
        variant="outline"
        onPress={() =>
          go(
            `/reports?type=prepaid&section=${prefix === 'package' ? 'packages' : 'memberships'}` as Href,
          )
        }
        testID={`${prefix}-holders-report`}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.sm } });
