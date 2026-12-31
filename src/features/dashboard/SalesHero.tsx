import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { dayKey } from '@/lib/dayKey';
import { changeBps, formatAmount, formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { DirectionView, spacing, useTheme } from '@/theme';
import { BottomSheet, Button, FitText, Icon, Text } from '@/ui';

import type { Dashboard } from './api';
import { dayPattern, earlierCash } from './earlierDays';

const BAR = 92;

/**
 * The dark card on top of Home (design step 2): today's sales beside yesterday's, the last seven days as bars, and the cash the
 * drawer should hold with Close Day. Sales are before refunds, as everywhere on Home; today's refunds stand on a line of their own,
 * and a tap on the amount says so. The front desk has no week here (its Home is today only).
 */
export function SalesHero({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { colors, radius } = useTheme();
  const { role } = useWorkspace();
  const [note, setNote] = useState(false);
  const total = data.sales?.total_minor ?? 0;
  const refunded = data.sales?.refunded_minor ?? 0;
  const days = data.revenue_7d ?? null;
  const yesterday = days && days.length > 1 ? days[days.length - 2]!.total_minor : null;
  const diff = yesterday === null ? 0 : total - yesterday;

  return (
    <View style={[styles.card, { backgroundColor: colors.band, borderRadius: radius.card }]} testID="kpi-sales">
      <View style={styles.top}>
        <Pressable style={styles.sales} onPress={() => setNote(true)} accessibilityRole="button" accessibilityLabel={`${t('home.salesToday')}: ${formatMoney(total)}`} testID="home-sales-note">
          <View style={styles.label}>
            <Text weight="semibold" style={{ color: colors.darkAction }}>
              {t('home.salesToday')}
            </Text>
            <Icon name="circleHelp" size={16} color={colors.onBandMuted} />
          </View>
          <FitText variant="amount" weight="bold" tabular color="onBand" testID="kpi-sales-value">
            {formatMoney(total)}
          </FitText>
        </Pressable>
        {diff !== 0 ? (
          <View style={styles.change} testID="home-sales-change">
            <Text weight="bold" tabular style={{ color: diff > 0 ? colors.darkAction : colors.onBand }}>
              {`${diff > 0 ? '↑' : '↓'} ${formatMoney(Math.abs(diff))}`}
            </Text>
            <Text variant="small" color="onBandMuted">
              {t('home.thanYesterday')}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="small" color="onBandMuted" testID="kpi-sales-sub">
        {[
          t('home.salesSub', {
            services: t('home.servicesCount', { count: Number(data.sales?.services ?? 0) }),
            sales: t('home.salesCount', { count: data.sales?.count ?? 0 }),
          }),
          ...(data.sales?.tips_minor ? [t('home.tipsPart', { amount: formatMoney(data.sales.tips_minor) })] : []),
        ].join(' · ')}
      </Text>
      {refunded > 0 ? (
        <Text variant="small" weight="semibold" color="onBand" testID="home-refunded">
          {t('home.refundedToday', { amount: formatMoney(refunded) })}
        </Text>
      ) : null}
      {days ? <Week days={days} /> : null}
      <View style={[styles.line, { backgroundColor: colors.bandLine }]} />
      <Cash data={data} onClose={can(role, 'viewClosing') ? () => router.push('/cash-closing') : undefined} />
      <BottomSheet open={note} onClose={() => setNote(false)} title={t('home.salesToday')}>
        <Text>{t('home.salesNote')}</Text>
        {refunded > 0 ? <Text weight="semibold">{t('home.refundedToday', { amount: formatMoney(refunded) })}</Text> : null}
        <Button label={t('home.openSales')} onPress={() => { setNote(false); router.push('/sales'); }} testID="home-open-sales" />
      </BottomSheet>
    </View>
  );
}

/** Seven bars, today's in mint; the best day and today carry their amount. Charts stay left-to-right in RTL. */
function Week({ days }: { days: NonNullable<Dashboard['revenue_7d']> }) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const max = Math.max(1, ...days.map((d) => d.total_minor));
  const best = days.findIndex((d) => d.total_minor === max);
  const last = days.length - 1;
  const week = days.reduce((sum, d) => sum + d.total_minor, 0);
  return (
    <View testID="home-revenue-7d" style={styles.week}>
      <DirectionView direction="ltr" style={styles.bars}>
        {days.map((d, i) => {
          const name = t(`common.days.${dayKey(d.date)}`);
          const says = d.total_minor > 0 && (i === best || i === last);
          // Two amounts side by side would run into each other: the best day keeps its own unless it was yesterday.
          const label = says && !(i === best && best === last - 1 && days[last]!.total_minor > 0) ? formatAmount(d.total_minor) : '';
          return (
            <View key={d.date} style={styles.bar} accessibilityLabel={`${name} ${formatMoney(d.total_minor)}`}>
              <View style={styles.over}>
                <Text variant="micro" weight="semibold" tabular numberOfLines={1} align="center" style={{ color: i === last ? colors.onBand : colors.onBandMuted }}>
                  {label}
                </Text>
              </View>
              <View style={[styles.fill, { height: Math.max(3, Math.round((d.total_minor / max) * BAR)), backgroundColor: i === last ? colors.darkAction : colors.barOnDark }]} />
              <View style={styles.day}>
                <FitText variant="micro" weight={i === last ? 'bold' : 'medium'} align="center" minScale={0.7} style={{ color: i === last ? colors.onBand : colors.onBandMuted }}>
                  {i === last ? t('common.todayShort') : name}
                </FitText>
              </View>
            </View>
          );
        })}
      </DirectionView>
      <Text variant="small" color="onBandMuted">{`${t('home.revenue7d')}: ${formatMoney(week)}`}</Text>
    </View>
  );
}

/** The cash the drawer should hold, with one short line; what else there is to say opens with the "?" (owner, 30 Dec 2026). */
function Cash({ data, onClose }: { data: Dashboard; onClose?: () => void }) {
  const [note, setNote] = useState(false);
  const { colors } = useTheme();
  const { t } = useTranslation();
  const dates = useDates();
  const { role } = useWorkspace();
  const closed = data.closing?.today_status;
  // Null: hidden by the blind count until today's count is sent (front desk).
  const blind = data.expected_cash === null;
  const cash = data.expected_cash ?? 0;
  const yesterday = data.expected_cash_yesterday ?? 0;
  // Whole percent vs yesterday; none when either day is zero (owner's app check A8).
  const change = Math.round((changeBps(cash, yesterday) ?? 0) / 100);
  // The drawer's total carries every day since the last count (the owner's answers to the A-to-Z report, 14 Dec 2026).
  const earlier = blind ? null : earlierCash(data.closing);
  const notes = [
    // Below zero only from records made before the drawer was checked (owner's fix list #9): say how to fix it.
    blind ? t('home.cashBlindSub') : cash < 0 ? t('home.cashBelowZero') : closed === 'approved' ? t('home.dayClosed') : closed === 'pending_approval' ? t('home.dayPending') : t('home.cashSub'),
    earlier
      ? earlier.lastCount
        ? // The date stays on one line ("Fri 13" / "Nov" split in Urdu on a phone).
          t('home.cashEarlier', { date: dates.day(earlier.lastCount, dayPattern(earlier.lastCount, data.business_date)).replace(/ /g, '\u00a0') })
        : t('home.cashEarlierNever')
      : null,
    !blind && change !== 0 ? `${change > 0 ? '↑' : '↓'} ${t('home.vsYesterday', { pct: `${Math.abs(change)}%`, amount: formatMoney(yesterday) })}` : null,
  ].filter(Boolean);
  return (
    <View style={styles.block} testID="kpi-expected-cash">
      <View style={styles.cash}>
        <Pressable style={styles.expected} onPress={() => setNote(true)} accessibilityRole="button" accessibilityLabel={`${t('home.expectedCash')}: ${blind ? t('home.cashBlind') : formatMoney(cash)}`} testID="home-cash-note">
          <View style={styles.label}>
            <Text variant="small" color="onBandMuted">
              {t('home.expectedCash')}
            </Text>
            <Icon name="circleHelp" size={16} color={colors.onBandMuted} />
          </View>
          <FitText variant="h3" weight="bold" tabular color="onBand" testID="kpi-expected-cash-value">
            {blind ? t('home.cashBlind') : formatMoney(cash)}
          </FitText>
        </Pressable>
        {onClose ? <Button label={t(can(role, 'countCash') ? 'home.closeDay' : 'home.viewClosing')} size="md" variant="dark" onPress={onClose} testID="home-close-day" /> : null}
      </View>
      {/* Under both, so that it stays one line on a phone. A blind count says it in the amount's place already. */}
      {blind ? null : (
        <Text variant="small" color="onBandMuted" testID="kpi-expected-cash-sub">
          {notes[0]}
        </Text>
      )}
      <BottomSheet open={note} onClose={() => setNote(false)} title={t('home.expectedCash')}>
        <View style={styles.notes} testID="home-cash-notes">
          {notes.map((line) => (
            <Text key={line}>{line}</Text>
          ))}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  notes: { gap: spacing.sm },
  card: { padding: spacing.lg, gap: spacing.md },
  // On the smallest phone the change goes under the amount.
  top: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: spacing.md },
  sales: { flexGrow: 1, flexShrink: 1, flexBasis: 170, minWidth: 0, gap: 2 },
  label: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  change: { alignItems: 'flex-end' },
  week: { gap: spacing.sm },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6 },
  bar: { flex: 1, minWidth: 0, alignItems: 'center', gap: spacing.xs },
  // An amount may be wider than its bar.
  over: { width: 84, marginHorizontal: -26 },
  day: { alignSelf: 'stretch' },
  fill: { alignSelf: 'stretch', borderTopStartRadius: 6, borderTopEndRadius: 6 },
  line: { height: 1 },
  block: { gap: spacing.xs },
  // The amount is never cut: with a long button on the smallest phone, the button goes under it.
  cash: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.md },
  expected: { flexGrow: 1, flexShrink: 1, flexBasis: 135, minWidth: 0, gap: 2 },
});
