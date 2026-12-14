import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { changeBps, formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, KpiCard, KpiGrid, useContentWidth } from '@/ui';

import type { Dashboard } from './api';
import { dayPattern, earlierCash } from './earlierDays';

/** Content width (beside the side navigation) from which the four cards fit side by side without squeezing. */
const FOUR_ACROSS_MIN = 1100;

/**
 * Expected cash (the hero card), sales, the day's visits and money out. Phones: the hero card over the others two to a
 * row (money out, the longest line, gets a row of its own). `row` (wider screens): the four side by side where they
 * fit, otherwise two by two — never three and a lone one.
 */
export function MoneyCards({ data, row }: { data: Dashboard; row?: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { role } = useWorkspace();
  const contentWidth = useContentWidth();
  const closed = data.closing?.today_status;
  // Null: hidden by the blind count until today's count is sent (front desk).
  const blind = data.expected_cash === null;
  const cash = data.expected_cash ?? 0;
  const yesterday = data.expected_cash_yesterday ?? 0;
  // Whole percent vs yesterday; none when either day is zero (owner's app check A8).
  const change = Math.round((changeBps(cash, yesterday) ?? 0) / 100);
  // The drawer's total carries every day since the last count: when one of them was never closed, a second line says
  // so (Arafath's answers to the A-to-Z report, 14 Dec 2026).
  const earlier = blind ? null : earlierCash(data.closing);
  const earlierLine = earlier
    ? earlier.lastCount
      ? t('home.cashEarlier', {
          // The date stays on one line ("Fri 13" / "Nov" split in Urdu on a phone).
          date: dates.day(earlier.lastCount, dayPattern(earlier.lastCount, data.business_date)).replace(/ /g, '\u00a0'),
        })
      : t('home.cashEarlierNever')
    : null;
  const a = data.appointments;
  // Side by side, every card fills its cell so the row's bottoms line up.
  const fill = row ? styles.fill : undefined;

  const hero = (
    <KpiCard
      key="cash"
      hero
      style={fill}
      icon="banknote"
      label={t('home.expectedCash')}
      value={blind ? t('home.cashBlind') : formatMoney(cash)}
      delta={!blind && change !== 0 ? { label: t('home.vsYesterday', { pct: `${Math.abs(change)}%`, amount: formatMoney(yesterday) }), trend: change > 0 ? 'up' : 'down' } : undefined}
      sub={[
        // Below zero only from records made before the drawer was checked (owner's fix list #9): say how to fix it.
        blind
          ? t('home.cashBlindSub')
          : cash < 0
          ? t('home.cashBelowZero')
          : closed === 'approved'
            ? t('home.dayClosed')
            : closed === 'pending_approval'
              ? t('home.dayPending')
              : t('home.cashSub'),
        earlierLine,
      ]
        .filter(Boolean)
        .join('\n')}
      action={
        can(role, 'viewClosing') ? (
          <Button
            label={t(can(role, 'countCash') ? 'home.closeDay' : 'home.viewClosing')}
            size="sm"
            variant={closed === 'approved' ? 'ghost' : 'secondary'}
            icon="banknote"
            onPress={() => router.push('/cash-closing')}
            testID="home-close-day"
          />
        ) : undefined
      }
      testID="kpi-expected-cash"
    />
  );
  const others: ReactNode[] = [
    <KpiCard
      key="sales"
      style={fill}
      icon="receipt"
      label={t('home.salesToday')}
      value={formatMoney(data.sales?.total_minor ?? 0)}
      sub={[
        t('home.salesSub', {
          services: t('home.servicesCount', { count: Number(data.sales?.services ?? 0) }),
          sales: t('home.salesCount', { count: data.sales?.count ?? 0 }),
        }),
        ...(data.sales?.tips_minor ? [t('home.tipsPart', { amount: formatMoney(data.sales.tips_minor) })] : []),
      ].join(' · ')}
      testID="kpi-sales"
    />,
    a ? (
      <KpiCard
        key="visits"
        style={fill}
        icon="calendar"
        label={t('home.appointmentsToday')}
        value={t('home.doneCount', { n: a.completed })}
        sub={t('home.appointmentsSub', { waiting: a.waiting + a.in_progress, booked: a.booked, noShow: a.no_show })}
        // Three lines: the agreed No-show words are long ("não compareceram", "no se presentó").
        subLines={3}
      />
    ) : null,
    data.money_out ? (
      <KpiCard
        key="out"
        style={fill}
        icon="coins"
        label={t('home.moneyOut')}
        value={formatMoney(data.money_out.expenses_minor + data.money_out.supplier_payments_minor)}
        sub={t('home.moneyOutSub', {
          purchases: formatMoney(data.money_out.supplier_payments_minor),
          expenses: formatMoney(data.money_out.expenses_minor),
        })}
        testID="kpi-money-out"
      />
    ) : null,
  ].filter(Boolean);

  if (row && contentWidth < FOUR_ACROSS_MIN) {
    return <KpiGrid minCell={360}>{[hero, ...others]}</KpiGrid>;
  }
  if (row) {
    return (
      <View style={styles.row}>
        <View style={[styles.cell, styles.heroCell]}>{hero}</View>
        {others.map((card, i) => (
          <View key={i} style={styles.cell}>
            {card}
          </View>
        ))}
      </View>
    );
  }
  return (
    <>
      {hero}
      <KpiGrid>{others}</KpiGrid>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg },
  cell: { flexGrow: 1, flexBasis: 220 },
  heroCell: { flexGrow: 1.5, flexBasis: 300 },
  fill: { flexGrow: 1 },
});
