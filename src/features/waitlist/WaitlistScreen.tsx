/**
 * The Waitlist (Release 7): everyone who wants a day that was full, the nearest day first. When a booking is cancelled or
 * moved and somebody fits, the front desk and managers get one alert that opens this page. A time offered is not held.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, EmptyState, FormError, HeaderBand, QueryState, Screen, SectionHeader, StatusPill, Text } from '@/ui';

import { useRemoveWaiting, useWaitlistOpen, type Waiting } from './api';
import { OfferSheet } from './OfferSheet';

export function WaitlistScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { branch } = useWorkspace();
  const list = useWaitlistOpen(branch.id);
  const [offering, setOffering] = useState<string | null>(null);
  const days = (rows: Waiting[]) => [...new Set(rows.map((w) => w.day))];

  return (
    <Screen
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
      header={
        <HeaderBand
          title={t('waitlist.title')}
          subtitle={branch.name}
          onBack
          right={<Button label={t('waitlist.add')} icon="plus" size="sm" variant="secondary" onPress={() => router.push('/waitlist/add')} testID="waitlist-add" />}
        />
      }
    >
      <View style={styles.stack}>
        <Text color="textSecondary">{t('waitlist.hint')}</Text>
        <QueryState query={list} isEmpty={(rows) => rows.length === 0} empty={<EmptyState illustration="queue-empty" icon="clipboard" message={t('waitlist.none')} hint={t('emptyHint.waitlist')} />}>
          {(rows) => (
            <View style={styles.stack}>
              {days(rows).map((day) => (
                <View key={day} style={styles.day}>
                  <SectionHeader title={dates.day(day, 'EEEE d MMMM')} />
                  {rows
                    .filter((w) => w.day === day)
                    .map((w) => (
                      <WaitingCard key={w.id} row={w} onOffer={() => setOffering(w.id)} />
                    ))}
                </View>
              ))}
            </View>
          )}
        </QueryState>
      </View>
      <OfferSheet row={list.data?.find((w) => w.id === offering) ?? null} onClose={() => setOffering(null)} />
    </Screen>
  );
}

function WaitingCard({ row: w, onOffer }: { row: Waiting; onOffer: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const remove = useRemoveWaiting(branch.id);
  const [asking, setAsking] = useState(false);
  const book = (day: BusinessDate) =>
    router.push({
      pathname: '/appointment/new',
      params: {
        kind: 'booking',
        customer: w.customer_id,
        customerName: w.customer_name,
        date: day,
        ...(w.employee_id ? { employee: w.employee_id } : {}),
        ...(w.service_ids.length ? { services: w.service_ids.join(','), options: w.option_ids.join(',') } : {}),
      },
    });
  return (
    <Card variant="outlined" style={styles.card} testID={`waiting-${w.customer_name}`}>
      <View style={styles.head}>
        <Text variant="h4" style={styles.flex}>
          {w.customer_name}
        </Text>
        {w.status === 'offered' ? <StatusPill tone="info" label={t('waitlist.offered')} /> : w.fits ? <StatusPill tone="success" label={t('waitlist.fits')} /> : null}
      </View>
      <Text>{[...(w.pets ?? []).flatMap((p) => p.name ?? []), ...w.services, ...w.options].join(' · ')}</Text>
      <Text variant="small" color="textSecondary">
        {[t(`waitlist.parts.${w.part}`), w.staff_name, t(w.source === 'page' ? 'waitlist.fromPage' : 'waitlist.fromTeam')].filter(Boolean).join(' · ')}
      </Text>
      {w.note ? <Text variant="small" color="textSecondary">{w.note}</Text> : null}
      {w.status === 'offered' && w.offered_time ? (
        <Text variant="small" color="textSecondary" testID="waiting-offered">
          {t('waitlist.offeredLine', { time: dates.at(w.offered_time, business.timezone, 'HH:mm'), name: w.offered_by ?? '' })}
        </Text>
      ) : null}
      <View style={styles.wrap}>
        <Button label={t('waitlist.offer')} icon="messageCircle" size="sm" disabled={!w.fits} onPress={onOffer} testID={`waiting-offer-${w.customer_name}`} />
        <Button label={t('customers.book')} icon="calendarPlus" size="sm" variant="outline" onPress={() => book(w.day)} testID={`waiting-book-${w.customer_name}`} />
        <Button
          label={t(asking ? 'waitlist.removeSure' : 'waitlist.remove')}
          size="sm"
          variant={asking ? 'secondary' : 'ghost'}
          loading={remove.isPending}
          onPress={() => (asking ? remove.mutate(w.id) : setAsking(true))}
          testID={`waiting-remove-${w.customer_name}`}
        />
      </View>
      {w.fits || w.status === 'offered' ? null : <Text variant="small" color="textSecondary">{t('waitlist.noTimeYet')}</Text>}
      <FormError error={remove.error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.xl },
  day: { gap: spacing.md },
  card: { gap: spacing.sm, alignItems: 'stretch' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  flex: { flex: 1 },
});
