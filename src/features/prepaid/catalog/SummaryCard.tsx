/**
 * The live summary under a package's or membership's price (Release 3.1, part C), from the maths in summary.ts:
 * "Normal value AED 250.00 · You charge AED 200.00 · Customer saves 20% · AED 20.00 per session". The saving is left out
 * when the price is not lower.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatBps, formatMoney } from '@/lib/money';
import { spacing, useTheme } from '@/theme';
import { Card, Icon, Text } from '@/ui';

import type { MembershipBenefit, PackageItem } from '../api';
import type { PickService } from './pickerGroups';
import { dropPart, packageSummary, percentSummary, visitsSummary } from './summary';

/** Stands in for the saving while its part of the sentence is taken out. */
const SAVING = '\u2063⁂\u2063';

function SummaryText({ text, testID }: { text: string | null; testID: string }) {
  const theme = useTheme();
  if (!text) return null;
  return (
    <Card variant="tinted" padding={spacing.lg} testID={testID}>
      <View style={styles.row}>
        <Icon name="calculator" size={18} color={theme.colors.primaryText} />
        <Text style={styles.flex}>{text}</Text>
      </View>
    </Card>
  );
}

/** A sentence with or without its saving part. */
function useSaving() {
  const { t } = useTranslation();
  return (
    key: 'prepaid.form.summaryPackage' | 'prepaid.form.summaryVisits',
    percent: number | null,
    values: Record<string, string | number>,
  ) =>
    percent === null
      ? dropPart(t(key, { ...values, percent: SAVING }), SAVING)
      : t(key, { ...values, percent: formatBps(percent * 100) });
}

export function PackageSummaryCard({
  items,
  services,
  price,
}: {
  items: PackageItem[];
  services: PickService[];
  price: number;
}) {
  const sentence = useSaving();
  const prices = new Map(services.map((s) => [s.id, s.price_minor]));
  const s = packageSummary(
    items
      .filter((i) => prices.has(i.service_id))
      .map((i) => ({ sessions: i.sessions, price_minor: prices.get(i.service_id)! })),
    price,
  );
  const text = s
    ? sentence('prepaid.form.summaryPackage', s.savedPercent, {
        value: formatMoney(s.value),
        price: formatMoney(s.price),
        each: formatMoney(s.each),
      })
    : null;
  return <SummaryText text={text} testID="package-summary" />;
}

export function MembershipSummaryCard({
  benefit,
  visits,
  percentBps,
  monthly,
  service,
}: {
  benefit: MembershipBenefit;
  visits: number | null;
  percentBps: number | null;
  monthly: number;
  /** The first service chosen (with All Services: the salon's first service). */
  service: PickService | undefined;
}) {
  const { t } = useTranslation();
  const sentence = useSaving();
  let text: string | null = null;
  if (benefit === 'visits') {
    const s = visitsSummary(visits, service?.price_minor ?? null, monthly);
    if (s)
      text = sentence('prepaid.form.summaryVisits', s.savedPercent, {
        count: s.count,
        each: formatMoney(s.each),
        value: formatMoney(s.value),
      });
  } else if (benefit === 'percent_off' && service) {
    const s = percentSummary(service.price_minor, percentBps);
    if (s)
      text = t('prepaid.form.summaryPercent', {
        price: formatMoney(s.price),
        service: service.name,
        amount: formatMoney(s.amount),
      });
  }
  return <SummaryText text={text} testID="membership-summary" />;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1 },
});
