import { useRouter, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { ConfirmEmailBanner } from '@/features/auth/ConfirmEmail';
import { useWorkspace } from '@/features/auth/session';
import { HoursAheadCard } from '@/features/hours/HoursAheadCard';
import { HoursMissingCard } from '@/features/hours/HoursMissingCard';
import { LateBaths } from '@/features/pets/LateBaths';
import { PetsDueCard } from '@/features/pets/PetsDueCard';
import { useLocked } from '@/features/plan/locks';
import { OldPapersCard } from '@/features/compliance/OldPapers';
import { PrivacyNotice } from '@/features/legal/PrivacyNotice';
import { PlanBanner } from '@/features/plan/PlanBanner';
import { isWith } from '@/features/queue/actions';
import { useAppointments, type Appointment } from '@/features/queue/api';
import { AppointmentActions } from '@/features/queue/AppointmentActions';
import { useQueueHandlers } from '@/features/queue/useQueueHandlers';
import { ClockCard } from '@/features/staff/ClockCard';
import { AlertsCard } from '@/features/webPush/AlertsCard';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useNow } from '@/lib/useNow';
import { TeamAlertsTip } from '@/features/teamAlerts/TeamAlertsTip';
import { spacing, useTheme } from '@/theme';
import { EmptyState, HeaderBand, KpiGrid, QueryState, Screen, SectionHeader, Text, useToneColors, useTwoPane, type IconName } from '@/ui';

import { showsCommission, useDashboard, useMyCommissionRate, type Dashboard } from './api';
import { PaidToday, TopServices } from './Charts';
import { HomeTop } from './HomeHeader';
import { RecentActivity, StaffToday } from './HomeSections';
import { NeedsAttention } from './NeedsAttention';
import { NewSalonHome, useNewSalon } from './NewSalonHome';
import { ListCard, NumberTile, QuickTiles } from './parts';
import { PrepaidTipCard } from './PrepaidTipCard';
import { SalesHero } from './SalesHero';
import { SetupCard } from './SetupCard';
import { TomorrowCard } from './TomorrowCard';
import { NextCustomerCard, VisitLine } from './VisitLines';

/** A new salon's own Home first; then the Home of the login: owner and manager, front desk, stylist. */
export function HomeScreen() {
  const fresh = useNewSalon();
  if (fresh) return <NewSalonHome state={fresh} />;
  return <UsualHome waiting={fresh === undefined} />;
}

function UsualHome({ waiting }: { waiting: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const now = useNow();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  const dashboard = useDashboard(branch.id);
  const rate = useMyCommissionRate(role === 'staff' ? employeeId : null);
  const today = useAppointments(branch.id, business.timezone, 'today');
  const handlers = useQueueHandlers();
  const money = can(role, 'viewMoney');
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
  const tiles = quick.filter((q) => q.show).map((q) => ({ ...q, label: t(`home.quick.${q.key}` as 'home.quick.customer', { context: branch.mode }) }));
  const openQueue = () => router.push('/queue');
  // Who is here first, by how long they wait; then the bookings by their time.
  const order = (a: Appointment) => (a.status === 'in_progress' ? 0 : a.status === 'waiting' ? 1 : 2);
  const visits = [...mine].sort((a, b) => order(a) - order(b) || a.scheduled_at.localeCompare(b.scheduled_at));
  const nobody = (
    <EmptyState
      illustration="queue-empty"
      message={t('queue.empty')}
      actionLabel={t('queue.addWalkIn')}
      onAction={() => router.push({ pathname: '/appointment/new', params: { kind: 'walk_in' } })}
    />
  );
  const lines = (title: string, rows: Appointment[], first = false) =>
    rows.length ? (
      <ListCard title={title} actionLabel={t('home.openQueue')} onAction={openQueue}>
        {rows.map((item, i) => (
          <VisitLine key={item.id} item={item} now={now} handlers={handlers} main={first && i === 0} />
        ))}
      </ListCard>
    ) : null;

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
        refreshing={dashboard.isRefetching}
        onRefresh={refresh}
        header={<HeaderBand top={<HomeTop subline={subline} />} />}
      >
        <QueryState query={waiting ? { ...dashboard, data: undefined, isPending: true, isError: false } : dashboard} skeletonRows={4}>
          {(data) => {
            const quickBlock = tiles.length ? <QuickTiles tiles={tiles} wide={columns} /> : null;
            const notices = (
              <>
                <ConfirmEmailBanner />
                <PlanBanner />
                <PrivacyNotice />
                <OldPapersCard />
                <AlertsCard stopped />
              </>
            );
            // One thing to do at a time (owner, 30 Dec 2026): the next one comes when this one is done or put off.
            const cards = (
              <>
                <TeamAlertsTip
                  otherwise={<SetupCard otherwise={<HoursMissingCard otherwise={<AlertsCard otherwise={<PrepaidTipCard />} />} />} />}
                />
                <HoursAheadCard />
              </>
            );
            const hero = money ? <SalesHero data={data} /> : null;
            const numbers = money ? <DayNumbers data={data} /> : null;
            const clock = role === 'staff' || role === 'cashier' ? <ClockCard /> : null;
            const queueBlock = can(role, 'addToQueue') ? (
              <View style={styles.block}>
                <LateBaths />
                {visits.length === 0 ? (
                  <>
                    <SectionHeader title={t('home.todaysQueue')} actionLabel={t('home.openQueue')} onAction={openQueue} />
                    {nobody}
                  </>
                ) : (
                  lines(t('home.nextCustomers'), visits.slice(0, columns ? 6 : 3), true)
                )}
              </View>
            ) : null;

            if (role === 'staff') {
              const [first, ...rest] = visits;
              return (
                <View style={[styles.sections, columns && styles.narrow]}>
                  {notices}
                  {clock}
                  {first ? (
                    <NextCustomerCard item={first} now={now} handlers={handlers} />
                  ) : (
                    <EmptyState illustration="queue-empty" message={t('home.noneForYou')} />
                  )}
                  <LateBaths />
                  {rest.length ? (
                    <ListCard title={t('home.then')} actionLabel={t('tabs.myBookings')} onAction={openQueue}>
                      {rest.slice(0, 4).map((item) => (
                        <VisitLine key={item.id} item={item} now={now} handlers={handlers} />
                      ))}
                    </ListCard>
                  ) : null}
                  {quickBlock}
                  {data.me ? <MyNumbers me={data.me} rate={rate.isError ? null : rate.data} /> : null}
                  {cards}
                  <TomorrowCard />
                  <PetsDueCard />
                </View>
              );
            }

            if (role === 'cashier' && !columns) {
              const here = visits.filter((v) => v.status !== 'booked');
              const booked = visits.filter((v) => v.status === 'booked');
              return (
                <View style={styles.sections}>
                  {notices}
                  {quickBlock}
                  <DayCounts items={appts} />
                  <View style={styles.block}>
                    <LateBaths />
                    {visits.length === 0 ? nobody : null}
                    {lines(t('home.waitingNow'), here.slice(0, 4), true)}
                  </View>
                  {lines(t('home.nextBookings'), booked.slice(0, 4))}
                  {clock}
                  {hero}
                  {numbers}
                  <NeedsAttention data={data} />
                  {cards}
                  <TomorrowCard />
                  <PetsDueCard />
                  <PaidToday data={data} />
                  <StaffToday data={data} />
                  <TopServices data={data} />
                </View>
              );
            }

            if (columns) {
              // Computers and tablets: the money and the day side by side, then what comes next and what needs doing.
              return (
                <View style={styles.sections}>
                  {notices}
                  <View style={styles.columns}>
                    <View style={styles.mainColumn}>
                      {hero}
                      {queueBlock}
                      <TomorrowCard />
                      <PetsDueCard />
                      {money ? <PaidToday data={data} /> : null}
                      <TopServices data={data} />
                      <StaffToday data={data} />
                      <RecentActivity data={data} />
                    </View>
                    <View style={styles.sideColumn}>
                      {clock}
                      {quickBlock}
                      {numbers}
                      <NeedsAttention data={data} />
                      {cards}
                    </View>
                  </View>
                </View>
              );
            }
            return (
              <View style={styles.sections}>
                {notices}
                {hero}
                {quickBlock}
                {numbers}
                {queueBlock}
                <NeedsAttention data={data} />
                {cards}
                {money ? <PaidToday data={data} /> : null}
                <TopServices data={data} />
                <TomorrowCard />
                <PetsDueCard />
                <StaffToday data={data} />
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

/** The day's visits and the money that went out. */
function DayNumbers({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const a = data.appointments;
  const out = data.money_out;
  return (
    <KpiGrid>
      {a ? (
        <NumberTile
          label={t('home.appointmentsToday')}
          value={t('home.doneCount', { n: a.completed })}
          sub={t('home.appointmentsSub', { waiting: a.waiting + a.in_progress, booked: a.booked, noShow: a.no_show })}
          testID="kpi-visits"
        />
      ) : null}
      {out ? (
        <NumberTile
          label={t('home.moneyOut')}
          value={formatMoney(out.expenses_minor + out.supplier_payments_minor)}
          sub={t('home.moneyOutSub', { purchases: formatMoney(out.supplier_payments_minor), expenses: formatMoney(out.expenses_minor) })}
          testID="kpi-money-out"
        />
      ) : null}
    </KpiGrid>
  );
}

/** The stylist's own day, with the way to their pay. */
function MyNumbers({ me, rate }: { me: NonNullable<Dashboard['me']>; rate: number | null | undefined }) {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <View style={styles.block}>
      <SectionHeader title={t('home.myNumbers')} actionLabel={t('tabs.pay')} onAction={() => router.push('/pay')} />
      <KpiGrid>
        <NumberTile label={t('home.me.services')} value={String(Number(me.services_today))} testID="kpi-my-services" />
        <NumberTile label={t('home.me.sales')} value={formatMoney(me.sales_today_minor)} testID="kpi-my-sales" />
        <NumberTile label={t('home.me.tips')} value={formatMoney(Number(me.tips_today_minor ?? 0))} testID="kpi-my-tips" />
        {showsCommission(rate, Number(me.commission_month_minor)) ? <NumberTile label={t('home.me.commission')} value={formatMoney(me.commission_month_minor)} testID="kpi-my-commission" /> : null}
      </KpiGrid>
    </View>
  );
}

/** The front desk's three counts; a tap opens the queue. */
function DayCounts({ items }: { items: Appointment[] }) {
  return (
    <View style={styles.counts}>
      {(['waiting', 'booked', 'in_progress'] as const).map((status) => (
        <Count key={status} status={status} count={items.filter((i) => i.status === status).length} />
      ))}
    </View>
  );
}
const TONE = { waiting: 'warning', booked: 'success', in_progress: 'info' } as const;
function Count({ status, count }: { status: keyof typeof TONE; count: number }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { radius } = useTheme();
  const tone = useToneColors(TONE[status]);
  return (
    <Pressable
      onPress={() => router.push('/queue')}
      accessibilityRole="button"
      accessibilityLabel={`${t(`status.${status}`)}: ${count}`}
      testID={`home-count-${status}`}
      style={({ pressed }) => [styles.count, { backgroundColor: tone.fill, borderRadius: radius.card }, pressed && styles.pressed]}
    >
      <Text variant="h2" weight="bold" tabular style={{ color: tone.ink }}>
        {count}
      </Text>
      <Text variant="small" weight="semibold" align="center" style={{ color: tone.ink }}>
        {t(`status.${status}`)}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sections: { gap: spacing.lg },
  narrow: { maxWidth: 720 },
  block: { gap: spacing.md },
  counts: { flexDirection: 'row', gap: spacing.sm },
  count: { flex: 1, alignItems: 'center', paddingVertical: spacing.md, paddingHorizontal: spacing.xs, gap: 2 },
  pressed: { opacity: 0.7 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing['2xl'] },
  mainColumn: { flex: 1.55, minWidth: 0, gap: spacing['2xl'] },
  sideColumn: { flex: 1, minWidth: 0, gap: spacing['2xl'] },
});
