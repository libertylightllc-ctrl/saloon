/** Home's two small charts (design step 2): how customers paid today, and the week's best services by sales. */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { chartMix, DirectionView, spacing, useTheme } from '@/theme';
import { Card, SectionHeader, Text } from '@/ui';

import type { Dashboard } from './api';
import { shares } from './shares';

export function PaidToday({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const mix = data.payment_mix ?? { cash: 0, card: 0, wallet: 0, deposits: 0 };
  const parts = (['card', 'cash', 'wallet', 'deposits'] as const).map((key) => ({ key, value: mix[key], ...chartMix[key] }));
  const percent = shares(parts.map((p) => p.value));
  const any = parts.some((p) => p.value > 0);
  return (
    <View style={styles.block} testID="home-paid-today">
      <SectionHeader title={t('home.paymentMix')} actionLabel={t('home.openSales')} onAction={() => router.push('/sales')} />
      <Card style={styles.gap}>
        {any ? (
          // Charts stay left-to-right in RTL (02-DESIGN-SYSTEM §5).
          <DirectionView direction="ltr" style={styles.stack}>
            {parts.map((p, i) =>
              p.value > 0 ? (
                <View key={p.key} style={[styles.part, { flex: p.value, backgroundColor: p.fill }]} accessibilityLabel={`${t(`home.mix.${p.key}`)} ${percent[i]}%`}>
                  {percent[i]! >= 12 ? (
                    <Text variant="small" weight="bold" tabular style={{ color: p.ink }}>{`${percent[i]}%`}</Text>
                  ) : null}
                </View>
              ) : null,
            )}
          </DirectionView>
        ) : (
          <Text color="textSecondary">{t('home.noSalesYet')}</Text>
        )}
        {parts.map((p) => (
          <View key={p.key} style={styles.legend} testID={`home-mix-${p.key}`}>
            <View style={[styles.dot, { backgroundColor: p.fill }]} />
            <Text style={styles.flex}>{t(`home.mix.${p.key}`)}</Text>
            <Text weight="semibold" tabular>
              {formatMoney(p.value)}
            </Text>
          </View>
        ))}
      </Card>
    </View>
  );
}

/** The bar is the amount; how often it was done stands beside the name. */
export function TopServices({ data }: { data: Dashboard }) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const router = useRouter();
  const { role } = useWorkspace();
  const services = data.top_services ?? [];
  if (services.length === 0) return null;
  const max = Math.max(1, ...services.map((s) => s.revenue_minor));
  const reports = can(role, 'viewReports');
  return (
    <View style={styles.block} testID="home-top-services">
      <SectionHeader title={t('home.topServices')} actionLabel={reports ? t('home.openReports') : undefined} onAction={reports ? () => router.push('/reports') : undefined} />
      <Card style={styles.gap}>
        {services.map((s) => (
          <View key={s.name} style={styles.service}>
            <View style={styles.legend}>
              <Text style={styles.flex}>{`${s.name} · ${t('home.timesCount', { n: Number(s.count) })}`}</Text>
              <Text weight="semibold" tabular>
                {formatMoney(s.revenue_minor)}
              </Text>
            </View>
            <View style={[styles.bar, { width: `${Math.max(1, Math.round((s.revenue_minor / max) * 100))}%`, backgroundColor: colors.primary500 }]} />
          </View>
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  gap: { gap: spacing.md },
  stack: { flexDirection: 'row', gap: 2, height: 28 },
  part: { borderRadius: 6, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', minWidth: 4 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 3 },
  flex: { flex: 1 },
  service: { gap: spacing.xs },
  bar: { height: 12, borderRadius: 5 },
});
