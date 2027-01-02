import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useNewPilotApplications } from '@/features/console/pilotApplications';
import { useDates } from '@/lib/useDates';
import { spacing, useTheme } from '@/theme';
import { Button, EmptyState, HeaderBand, Icon, ListRow, QueryState, Screen, SegmentTabs, StatusPill, Text, useToast, useWide, type StatusKey } from '@/ui';

import { useMarkRead, useNotifications, useUnread, type AlertKind } from './api';
import { notificationHref } from './links';
import { NOTIFICATION_ICON, useNotificationText } from './text';

/** What became of the booking an alert is about: "Moved" and "Cancelled" stand out. */
function AlertState({ state }: { state: string }) {
  const { t } = useTranslation();
  if (state === 'moved') return <StatusPill tone="warning" label={t('notifications.moved')} testID="alert-moved" />;
  if (state === 'cancelled') return <StatusPill status="cancelled" tone="error" testID="alert-cancelled" />;
  return <StatusPill status={state as StatusKey} />;
}

/** Bell → everything that happened for me, newest first; tapping one opens it. It opens on the bookings,
 * or on the rest when only there is something new. */
export function NotificationsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const dates = useDates();
  const { business, member } = useWorkspace();
  const unreadNow = useUnread(member.id);
  const counts = unreadNow.data ?? { bookings: 0, other: 0 };
  const [picked, setPicked] = useState<AlertKind | null>(null);
  // Chosen once, when the numbers are known: reading the alerts must not change the tab.
  if (!picked && (unreadNow.data || unreadNow.isError)) setPicked(counts.other > 0 && counts.bookings === 0 ? 'other' : 'bookings');
  const kind = picked ?? 'bookings';
  const list = useNotifications(member.id, kind, picked !== null);
  const rows = list.data?.pages.flat();
  // Show More is a wish, kept until its page is there: a refresh at the same moment (a new alert, coming back to the
  // window) stops the page being read, and the tap must not be lost.
  const pages = list.data?.pages.length ?? 0;
  const [wanted, setWanted] = useState(0);
  const { fetchNextPage, hasNextPage, isFetching, isError } = list;
  const more = wanted > pages && hasNextPage && !isError;
  useEffect(() => {
    if (more && !isFetching) void fetchNextPage();
  }, [more, isFetching, fetchNextPage]);
  const mark = useMarkRead(member.id);
  const words = useNotificationText();
  const toast = useToast();
  const wide = useWide();
  const unread = counts.bookings + counts.other;
  const pilotNew = useNewPilotApplications();

  const readAll = (
    <Button
      label={t('notifications.markAll')}
      size="sm"
      variant="secondary"
      // Nothing to mark: the button says so by being off.
      disabled={unread === 0}
      onPress={() => mark.mutate(null, { onSuccess: () => toast(t('notifications.markedRead', { count: unread })) })}
      loading={mark.isPending}
      testID="notifications-read-all"
    />
  );

  // The owner and managers choose which alerts about the team they get, and everybody if this device rings.
  const settings = (
    <Button
      label={t('teamAlerts.settings')}
      size="sm"
      variant="secondary"
      icon="settings"
      onPress={() => router.push('/notification-settings')}
      testID="notifications-settings"
    />
  );

  return (
    <Screen
      refreshing={list.isRefetching && !list.isFetchingNextPage}
      onRefresh={() => void list.refetch()}
      header={
        <HeaderBand
          title={t('notifications.title')}
          onBack
          right={
            wide ? (
              <View style={styles.readAll}>
                {settings}
                {readAll}
              </View>
            ) : undefined
          }
        >
          {/* On a phone the button has a line of its own: beside the title it pushed Help off the screen. */}
          {wide ? null : (
            <View style={styles.readAll}>
              {settings}
              {readAll}
            </View>
          )}
          <SegmentTabs<AlertKind>
            items={[
              { key: 'bookings', label: t('notifications.tabs.bookings'), badge: counts.bookings },
              { key: 'other', label: t('notifications.tabs.other'), badge: counts.other },
              { key: 'all', label: t('notifications.tabs.all') },
            ]}
            value={kind}
            onChange={(next) => {
              setWanted(0);
              setPicked(next);
            }}
            testID="notifications-tab"
          />
        </HeaderBand>
      }
    >
      <View style={styles.list}>
        {/* Platform owners: the pilot applications still New, first (owner's fix list A1); they go once decided. */}
        {pilotNew > 0 ? (
          <ListRow
            testID="notification-pilot-new"
            leading={
              <View style={[styles.icon, { backgroundColor: theme.colors.primary50 }]}>
                <Icon name="sparkles" size={18} color={theme.colors.primary500} />
              </View>
            }
            title={t('console.pilot.newCount', { count: pilotNew })}
            trailing={<Text variant="small" color="primaryText">{t('console.pilot.review')}</Text>}
            chevron
            onPress={() => router.push('/console?tab=pilot')}
          />
        ) : null}
        <QueryState
          query={{ ...list, data: rows }}
          isEmpty={(all) => all.length === 0 && pilotNew === 0}
          empty={<EmptyState illustration="no-results" icon="bell" message={t(kind === 'bookings' ? 'notifications.emptyBookings' : 'notifications.empty')} />}
        >
          {(shown) => (
            <View style={styles.list}>
              {shown.map((n) => {
                const w = words(n);
                return (
                  <View key={n.id} style={n.read_at ? undefined : [styles.unread, { borderColor: theme.colors.primary500, borderRadius: theme.radius.md }]}>
                    <ListRow
                      testID={`notification-${n.type}`}
                      leading={
                        <View style={[styles.icon, { backgroundColor: n.read_at ? theme.colors.neutral.n20 : theme.colors.primary50 }]}>
                          <Icon name={NOTIFICATION_ICON[n.type as keyof typeof NOTIFICATION_ICON] ?? 'bell'} size={18} color={n.read_at ? theme.colors.textSecondary : theme.colors.primary500} />
      
                  </View>
                    }
                    title={w.title}
                    badges={n.state ? <AlertState state={n.state} /> : undefined}
                    meta={[w.body, dates.at(n.created_at, business.timezone, 'd MMM · HH:mm')]}
                    chevron
                    onPress={() => {
                      if (!n.read_at) mark.mutate([n.id]);
                      router.push(notificationHref(n));
                    }}
                  />
                  </View>
                );
              })}
              {list.hasNextPage ? (
                <Button
                  label={t('notifications.showMore')}
                  variant="outline"
                  loading={more || list.isFetchingNextPage}
                  onPress={() => {
                    setWanted(pages + 1);
                    if (isError) void fetchNextPage();
                  }}
                  testID="notifications-more"
                />
              ) : null}
            </View>
          )}
        </QueryState>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  readAll: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  list: { gap: spacing.sm },
  // A new one: a coloured edge at the start of the row.
  unread: { borderStartWidth: 4 },
  icon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
