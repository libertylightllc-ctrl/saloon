/**
 * More → Leave (Release 2, Part A). The owner and managers: requests waiting for a decision and the branch's leave
 * coming up, with Add Leave. Anyone with a staff record: their own leave, days used and left, and Request Leave.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
<<<<<<< special-hours
import { branchToday } from '@/lib/branchDay';
=======
import { Unlocked } from '@/features/plan/PlanLock';
import { businessDate } from '@/lib/dates';
>>>>>>> pricing-plans
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, EmptyState, HeaderBand, QueryState, Screen, SegmentTabs } from '@/ui';

import { useLeaveBalances, useLeaves, type Leave } from './api';
import { LeaveBookingsSheet } from './LeaveBookingsSheet';
import { LeaveFormSheet, type BookingsTarget } from './LeaveFormSheet';
import { LeaveSheet } from './LeaveSheet';
import { Balances, LeaveRow } from './parts';

type Tab = 'requests' | 'branch' | 'mine';

export function LeaveScreen() {
  const { t } = useTranslation();
  const { tab: askedTab } = useLocalSearchParams<{ tab?: string }>();
  const { business, branch, role, employeeId } = useWorkspace();
  const manages = can(role, 'manageRoster');
  const tabs: Tab[] = [...(manages ? (['requests', 'branch'] as const) : []), ...(employeeId ? (['mine'] as const) : [])];
  const [tab, setTab] = useState<Tab>(() => (tabs.includes(askedTab as Tab) ? (askedTab as Tab) : (tabs[0] ?? 'mine')));
  const today = branchToday(business.timezone);
  const requests = useLeaves(business.id, { branchId: branch.id, statuses: ['requested'], soonest: true }, manages);
  const upcoming = useLeaves(business.id, { branchId: branch.id, statuses: ['approved'], endsFrom: today, soonest: true }, manages && tab === 'branch');
  const mine = useLeaves(business.id, { employeeId: employeeId ?? undefined }, tab === 'mine');
  const balances = useLeaveBalances(business.id, tab === 'mine' ? employeeId : null);
  const [form, setForm] = useState<'request' | 'add' | null>(null);
  const [picked, setPicked] = useState<Leave | null>(null);
  const [bookings, setBookings] = useState<BookingsTarget | null>(null);
  const waiting = requests.data?.length ?? 0;
  const shown = tab === 'requests' ? requests : tab === 'branch' ? upcoming : mine;

  return (
    <>
      <Screen
        refreshing={shown.isRefetching}
        onRefresh={() => void shown.refetch()}
        header={
          <HeaderBand title={t('leave.title')} subtitle={t('leave.subtitle')} onBack>
            {tabs.length > 1 ? (
              <SegmentTabs<Tab>
                items={tabs.map((key) => ({ key, label: t(`leave.tabs.${key}`), ...(key === 'requests' && waiting > 0 ? { badge: waiting } : {}) }))}
                value={tab}
                onChange={setTab}
                testID="leave-tabs"
              />
            ) : null}
          </HeaderBand>
        }
      >
        <View style={styles.body}>
          {tab === 'mine' ? (
            <>
              <Unlocked feature="leave"><Button label={t('leave.request')} icon="plus" onPress={() => setForm('request')} testID="leave-request" /></Unlocked>
              <QueryState query={balances}>{(rows) => <Balances rows={rows} testID="leave-balances" />}</QueryState>
            </>
          ) : null}
          {tab === 'branch' ? <Unlocked feature="leave"><Button label={t('leave.add')} icon="plus" onPress={() => setForm('add')} testID="leave-add" /></Unlocked> : null}
          <QueryState
            query={shown}
            isEmpty={(rows) => rows.length === 0}
            empty={<EmptyState illustration="no-results" message={t(`leave.empty.${tab}`)} />}
          >
            {(rows) => (
              <View style={styles.list}>
                {rows.map((l) => (
                  <LeaveRow key={l.id} leave={l} showName={tab !== 'mine'} onPress={() => setPicked(l)} />
                ))}
              </View>
            )}
          </QueryState>
        </View>
      </Screen>
      <LeaveFormSheet mode={form ?? 'request'} open={form !== null} onClose={() => setForm(null)} onBookings={setBookings} />
      <LeaveSheet leave={picked} onClose={() => setPicked(null)} onBookings={setBookings} />
      <LeaveBookingsSheet target={bookings} onClose={() => setBookings(null)} />
    </>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  list: { gap: spacing.sm },
});
