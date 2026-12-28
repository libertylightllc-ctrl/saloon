import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { Appointment } from '@/features/queue/api';
import { mayCloseLater } from '@/features/queue/notClosed';
import { UndoNoShow } from '@/features/queue/UndoNoShow';
import { visitServices } from '@/features/queue/visitServices';
import { branchToday } from '@/lib/branchDay';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, ListRow, SectionHeader, StatusPill, Text } from '@/ui';

import type { NoBillVisit } from './api';

/** Visits completed without a bill, on their own day; nothing when there are none. */
export function NoBillVisits({ visits }: { visits: readonly NoBillVisit[] }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  if (visits.length === 0) return null;
  return (
    <View style={styles.list} testID="customer-no-bill">
      <SectionHeader title={t('notClosed.noBill')} />
      {visits.map((v) => (
        <ListRow
          key={v.id}
          title={[v.pet, (v.services ?? []).join(' + ') || t('queue.noServices')].filter(Boolean).join(' · ')}
          meta={[dates.at(new Date(v.scheduled_at), business.timezone, 'd MMM yyyy · HH:mm')]}
        />
      ))}
    </View>
  );
}

/** The customer's no-shows from earlier days, each with Undo No-show: for the owner and managers. */
export function OldNoShows({ visits }: { visits: readonly Appointment[] }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business, role } = useWorkspace();
  const today = branchToday(business.timezone);
  const old = visits.filter((v) => v.business_date < today);
  if (!mayCloseLater(role) || old.length === 0) return null;
  return (
    <View style={styles.list} testID="customer-old-no-shows">
      <SectionHeader title={t('customers.noShowsLabel')} />
      {old.map((v) => (
        <Card key={v.id} variant="outlined" style={styles.card}>
          <View style={styles.head}>
            <Text variant="bodyStrong" style={styles.title}>
              {[v.pets?.name, visitServices(v).join(' + ') || t('queue.noServices')].filter(Boolean).join(' · ')}
            </Text>
            <StatusPill status="no_show" />
          </View>
          <Text color="textSecondary">{dates.at(new Date(v.scheduled_at), business.timezone, 'EEE d MMM yyyy · HH:mm')}</Text>
          <View style={styles.button}>
            <UndoNoShow item={v} small />
          </View>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { gap: spacing.sm, alignItems: 'stretch' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
  button: { alignItems: 'flex-start' },
});
