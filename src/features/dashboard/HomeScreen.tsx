import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { LateBaths } from '@/features/pets/LateBaths';
import { PetsDueCard } from '@/features/pets/PetsDueCard';
import { isWith } from '@/features/queue/actions';
import { useAppointments } from '@/features/queue/api';
import { QueueRow } from '@/features/queue/QueueRow';
import { useQueueHandlers } from '@/features/queue/useQueueHandlers';
import { AppointmentActions } from '@/features/queue/AppointmentActions';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useNow } from '@/lib/useNow';
import { spacing, useTheme } from '@/theme';
import {
  CategoryCircle,
  EmptyState,
  HeaderBand,
  KpiCard,
  KpiGrid,
  QueryState,
  Screen,
  SectionHeader,
  useTwoPane,
  useWide,
  type IconName,
} from '@/ui';

import { showsCommission, useDashboard, useMyCommissionRate } from './api';
import { HomeTop } from './HomeHeader';
import { RecentActivity, RevenueCards, StaffToday, TopServices } from './HomeSections';
import { PlanBanner } from '@/features/plan/PlanBanner';
import { ConfirmEmailBanner } from '@/features/auth/ConfirmEmail';
import { useLocked } from '@/features/plan/locks';

import { MoneyCards } from './MoneyCards';
import { PrepaidTipCard } from './PrepaidTipCard';
import { SetupCard } from './SetupCard';
import { NeedsAttention } from './NeedsAttention';
import { TomorrowCard } from './TomorrowCard';
import { ClockCard } from '@/features/staff/ClockCard';
import { HoursAheadCard } from '@/features/hours/HoursAheadCard';
import { HoursMissingCard } from '@/features/hours/HoursMissingCard';
import { AlertsCard } from '@/features/webPush/AlertsCard';

export function HomeScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const now = useNow();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  const dashboard = useDashboard(branch.id);
  const rate = useMyCommissionRate(role === 'staff' ? employeeId : null);
  const today = useAppointments(branch.id, business.timezone, 'today');
  const handlers = useQueueHandlers();
  const money = can(role, 'viewMoney');
  const wide = useWide();
  // Two columns once there is room for them (most tablets in landscape, every computer).
  const columns = useTwoPane();

  const appts = today.data ?? [];
  const active = appts.filter((a) => ['waiting', 'in_progress', 'booked'].includes(a.status));
  const mine = role === 'staff' ? active.filter((a) => !a.employee_id || isWith(a, employeeId)) : active;
  const subline = t('home.subline', {
    queue: appts.filter((a) => a.status === 'waiting' || a.status === 'in_progress').length,
    booked: appts.filter((a) => a.status === 'booked').length,
  });

  const locked = useLocked();
  const quick: { key: string; icon: IconName; href: Href; show: boolean }[] = [
    { key: 'walkIn', icon: 'userPlus', href: { pathname: '/appointment/new', params: { kind: 'walk_in' } }, show: can(role, 'addToQueue') },
    { key: 'book', icon: 'calendarPlus', href: { pathname: '/appointment/new', params: { kind: 'booking' } }, show: can(role, 'book', rules) },
    { key: 'newSale', icon: 'receipt', href: '/sale', show: can(role, 'sell', rules) },
    { key: 'customer', icon: 'contact', href: '/customers/form', show: can(role, 'manageCustomers') },
    // The front desk pays small things from the drawer: "Petty cash".
    { key: role === 'cashier' ? 'pettyCash' : 'expense', icon: 'coins', href: '/expenses/new', show: can(role, 'addExpense') || can(role, 'pettyCash') },
    // Stock only for those who do something there (count, order, receive, edit), not a read-only look (E8).
    {
      key: locked('stock') ? 'products' : 'stock',
      icon: 'boxes',
      href: '/inventory',
      show: (['countStock', 'orderStock', 'receiveDelivery', 'manageInventory'] as const).some((c) => can(role, c)),
    },
  ];
  const shown = quick.filter((q) => q.show);
  // A grid, never a sliding or cut-off row: up to four across a phone, otherwise three to a row (always three in the
  // narrow side column of wider screens).
  const perRow = !wide && shown.length <= 4 ? shown.length : 3;
  const quickRow = (
    <View style={styles.circleGrid}>
      {shown.map((q, i) => (
        <View key={q.key} style={[styles.circleCell, { width: `${100 / perRow}%` }]}>
          <CategoryCircle
            icon={q.icon}
            index={i}
            label={t(`home.quick.${q.key}` as 'home.quick.customer', { context: branch.mode })}
            onPress={() => router.push(q.href)}
            testID={`home-quick-${q.key}`}
          />
        </View>
      ))}
    </View>
  );

  const refresh = () => {
    void dashboard.refetch();
    void today.refetch();
  };

  return (
    <>
      <Screen
        insetBottom={false}
        background="gradient"
        width="full"
        overlapHeader={money}
        refreshing={dashboard.isRefetching}
        onRefresh={refresh}
        header={
          <HeaderBand top={<HomeTop subline={subline} />}>
            {theme.variants.homeTop === 'wordmark' && !wide ? quickRow : null}
          </HeaderBand>
        }
      >
        <QueryState query={dashboard} skeletonRows={4}>
          {(data) => {
            const setup = <SetupCard />;
            const mine_ = data.me ? (
              <KpiGrid>
                <KpiCard icon="scissors" label={t('home.me.services')} value={String(Number(data.me.services_today))} />
                <KpiCard icon="receipt" label={t('home.me.sales')} value={formatMoney(data.me.sales_today_minor)} />
                {showsCommission(rate.isError ? null : rate.data, Number(data.me.commission_month_minor)) ? (
                  <KpiCard icon="coins" label={t('home.me.commission')} value={formatMoney(data.me.commission_month_minor)} testID="kpi-my-commission" />
                ) : null}
                <KpiCard icon="handCoins" label={t('home.me.tips')} value={formatMoney(Number(data.me.tips_today_minor ?? 0))} testID="kpi-my-tips" />
              </KpiGrid>
            ) : null;
            const clock = role === 'staff' || role === 'cashier' ? <ClockCard /> : null;
            const quickBlock =
              theme.variants.homeTop === 'profile' || wide ? (
                <View style={styles.block}>
                  <SectionHeader title={t('home.quickActions')} />
                  {quickRow}
                </View>
              ) : null;
            const queueBlock = can(role, 'addToQueue') ? (
              <View style={styles.block}>
                <SectionHeader title={t('home.todaysQueue')} actionLabel={t('home.openQueue')} onAction={() => router.push('/queue')} />
                <LateBaths />
                {mine.length === 0 ? (
                  <EmptyState
                    illustration="queue-empty"
                    message={t('queue.empty')}
                    actionLabel={t('queue.addWalkIn')}
                    onAction={() => router.push({ pathname: '/appointment/new', params: { kind: 'walk_in' } })}
                  />
                ) : (
                  mine.slice(0, columns ? 8 : 5).map((item) => (
                    <QueueRow
                      key={item.id}
                      item={item}
                      now={now}
                      timeZone={business.timezone}
                      compact
                      busy={handlers.isBusy(item.id)}
                      onAction={handlers.onAction}
                      canSell={handlers.canPay(item)}
                    />
                  ))
                )}
              </View>
            ) : null;

            if (columns) {
              // Computer / tablet dashboard (Option A): numbers across the top, the day on the left, what needs
              // doing on the right.
              return (
                <View style={styles.sections}>
                  <ConfirmEmailBanner />
                  <PlanBanner />
                  <AlertsCard stopped />
                  {money ? <MoneyCards data={data} row /> : null}
                  {mine_}
                  {setup}
                  <HoursMissingCard />
                  <PrepaidTipCard />
                  <AlertsCard />
                  <HoursAheadCard />
                  <View style={styles.columns}>
                    <View style={styles.mainColumn}>
                      {queueBlock}
                      <TomorrowCard />
                      <PetsDueCard />
                      {money ? <RevenueCards data={data} /> : null}
                      <TopServices data={data} />
                    </View>
                    <View style={styles.sideColumn}>
                      {clock}
                      <NeedsAttention data={data} />
                      {quickBlock}
                      <StaffToday data={data} />
                      <RecentActivity data={data} />
                    </View>
                  </View>
                </View>
              );
            }
            return (
              <View style={styles.sections}>
                <ConfirmEmailBanner />
                <PlanBanner />
                <AlertsCard stopped />
                {money ? <MoneyCards data={data} /> : null}
                {mine_}
                {setup}
                <HoursMissingCard />
                <PrepaidTipCard />
                <AlertsCard />
                <HoursAheadCard />
                {clock}
                <NeedsAttention data={data} />
                {quickBlock}
                {queueBlock}
                <TomorrowCard />
                <PetsDueCard />
                {money ? <RevenueCards data={data} /> : null}
                <StaffToday data={data} />
                <TopServices data={data} />
                <RecentActivity data={data} />
              </View>
            );
          }}
        </QueryState>
      </Screen>
      <AppointmentActions item={handlers.menuItem(today.data)} onClose={handlers.closeMenu} />
      {handlers.sheet}
    </>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing['2xl'] },
  block: { gap: spacing.md },
  circleGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.lg },
  circleCell: { alignItems: 'center' },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing['2xl'] },
  mainColumn: { flex: 2, minWidth: 0, gap: spacing['2xl'] },
  sideColumn: { flex: 1, minWidth: 0, gap: spacing['2xl'] },
});
