/**
 * More → Special Hours (22 Dec 2026): the closed days and special hours running now or coming, and the weekly breaks.
 * Owners and managers add and change them; everyone else in the branch reads them.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, EmptyState, HeaderBand, ListRow, QueryState, Screen, SegmentTabs, StatusPill } from '@/ui';

import { useBranchHours, useHoursBookings, type Break, type SpecialHours } from './api';
import { useBranchPeople } from '@/features/leave/api';
import { BreakSheet, type BreakDraft } from './BreakSheet';
import { HoursBookingsSheet } from './HoursBookingsSheet';
import { useHoursWords } from './labels';
import { ShareHoursSheet } from './ShareHoursSheet';

type Tab = 'special' | 'breaks';

export function HoursScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { tab: askedTab, bookings: askedBookings } = useLocalSearchParams<{ tab?: string; bookings?: string }>();
  const { branch, role } = useWorkspace();
  const manages = can(role, 'manageHours');
  const hours = useBranchHours(branch.id);
  const bookings = useHoursBookings(branch.id, manages);
  const [tab, setTab] = useState<Tab>(askedTab === 'breaks' ? 'breaks' : 'special');
  const [draft, setDraft] = useState<BreakDraft | null>(null);
  const [share, setShare] = useState<SpecialHours | null>(null);
  // After saving hours that some bookings no longer fit, the list opens by itself. This screen is already there under
  // the form then, so the address is read on every draw, not only the first.
  const [tapped, setTapped] = useState(false);
  const listOpen = tapped || askedBookings === '1';
  const closeList = () => {
    setTapped(false);
    if (askedBookings) router.setParams({ bookings: undefined });
  };
  const waiting = bookings.data?.length ?? 0;

  return (
    <>
      <Screen
        refreshing={hours.isRefetching}
        onRefresh={() => void hours.refetch()}
        header={
          <HeaderBand title={t('hours.title')} subtitle={t('hours.subtitle')} onBack>
            <SegmentTabs<Tab>
              items={[
                { key: 'special', label: t('hours.tabs.special') },
                { key: 'breaks', label: t('hours.tabs.breaks') },
              ]}
              value={tab}
              onChange={setTab}
              testID="hours-tabs"
            />
          </HeaderBand>
        }
      >
        <View style={styles.body}>
          {manages && waiting > 0 ? (
            <ListRow
              title={t('hours.bookings.row', { count: waiting })}
              meta={[t('hours.bookings.rowHint')]}
              chevron
              onPress={() => setTapped(true)}
              testID="hours-bookings-row"
            />
          ) : null}
          {tab === 'special' ? (
            <>
              {manages ? (
                <View style={styles.actions}>
                  <Button label={t('hours.add')} icon="plus" onPress={() => router.push('/hours/edit')} testID="hours-add" />
                  <Button label={t('hours.ramadan.title')} icon="calendarClock" variant="secondary" onPress={() => router.push({ pathname: '/hours/edit', params: { preset: 'ramadan' } })} testID="hours-ramadan" />
                  <Button label={t('hours.holidays.title')} icon="calendar" variant="secondary" onPress={() => router.push('/hours/holidays')} testID="hours-holidays" />
                </View>
              ) : null}
              <QueryState query={hours} isEmpty={(h) => h.special.length === 0} empty={<EmptyState illustration="no-results" icon="clock" message={t(manages ? 'hours.empty.special' : 'hours.empty.specialRead')} />}>
                {(h) => (
                  <View style={styles.list}>
                    {h.special.map((s) => (
                      <SpecialRow
                        key={s.id}
                        special={s}
                        onPress={manages ? () => router.push({ pathname: '/hours/edit', params: { group: s.group_id } }) : undefined}
                        onShare={() => setShare(s)}
                      />
                    ))}
                  </View>
                )}
              </QueryState>
            </>
          ) : (
            <>
              {manages ? <Button label={t('hours.breaks.add')} icon="plus" onPress={() => setDraft({ key: 'friday_prayer' })} testID="break-add" /> : null}
              <QueryState query={hours} isEmpty={(h) => h.breaks.length === 0} empty={<EmptyState illustration="no-results" icon="clock" message={t(manages ? 'hours.empty.breaks' : 'hours.empty.breaksRead')} />}>
                {(h) => (
                  <View style={styles.list}>
                    {h.breaks.map((b) => (
                      <BreakRow key={b.id} item={b} onPress={manages ? () => setDraft(b) : undefined} />
                    ))}
                  </View>
                )}
              </QueryState>
            </>
          )}
        </View>
      </Screen>
      <BreakSheet draft={draft} onClose={() => setDraft(null)} />
      <HoursBookingsSheet open={listOpen} onClose={closeList} />
      <ShareHoursSheet special={share} onClose={() => setShare(null)} />
    </>
  );
}

function SpecialRow({ special: s, onPress, onShare }: { special: SpecialHours; onPress?: () => void; onShare: () => void }) {
  const { t } = useTranslation();
  const words = useHoursWords();
  return (
    <ListRow
      testID={`hours-row-${s.group_id}`}
      title={words.name(s)}
      meta={[
        words.days(s.from, s.to),
        ...(s.kind === 'open' && s.hours ? [words.hours(s.hours)] : []),
        ...(s.friday_hours ? [t('hours.fridayLine', { hours: words.hours(s.friday_hours) })] : []),
        ...s.staff.map((p) => `${p.name}: ${p.hours ? words.hours(p.hours) : t('hours.staff.off')}`),
      ]}
      badges={
        <View style={styles.badges}>
          <StatusPill tone={s.kind === 'closed' ? 'error' : 'info'} label={t(s.kind === 'closed' ? 'hours.closed' : 'hours.open')} />
          {s.estimated ? <StatusPill tone="warning" label={t('hours.estimated')} /> : null}
          {s.repeats ? <StatusPill tone="neutral" label={t('hours.repeats')} /> : null}
        </View>
      }
      trailing={<Button label={t('hours.share.short')} variant="row" size="sm" onPress={onShare} testID={`hours-share-${s.group_id}`} />}
      onPress={onPress}
    />
  );
}

function BreakRow({ item, onPress }: { item: Break; onPress?: () => void }) {
  const { t } = useTranslation();
  const words = useHoursWords();
  const { branch } = useWorkspace();
  const people = useBranchPeople(branch.id);
  return (
    <ListRow
      testID={`break-row-${item.id}`}
      title={words.breakName(item)}
      meta={[
        `${words.weekdays(item.weekdays)} · ${words.hours([[item.from_min, item.to_min]])}`,
        item.employee_id ? (people.data?.find((p) => p.id === item.employee_id)?.full_name ?? '—') : t('hours.breaks.everyone'),
      ]}
      chevron={Boolean(onPress)}
      onPress={onPress}
    />
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  actions: { gap: spacing.sm },
  list: { gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
