import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { visitName } from '@/features/pets/VisitPet';
import { branchToday } from '@/lib/branchDay';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, SectionHeader, StatusPill, Text } from '@/ui';

import type { Appointment } from './api';
import { CloseButtons, useCloseVisit } from './CloseVisit';
import { useNotClosed } from './useNotClosed';
import { visitServices } from './visitServices';

const FIRST = 3;

/** On the Queue, above the list: the visits from earlier days this login may close. Gone when there are none. */
export function NotClosedCard() {
  const { t } = useTranslation();
  const items = useNotClosed();
  if (items.length === 0) return null;
  return (
    <View style={styles.list} testID="not-closed">
      <SectionHeader title={t('notClosed.title', { count: items.length })} />
      <Text color="textSecondary">{t('notClosed.hint')}</Text>
      <NotClosedList items={items} names />
    </View>
  );
}

/** The visits with their buttons; with `names` each says who it was. The first three, the rest on a tap. */
export function NotClosedList({ items, names }: { items: readonly Appointment[]; names?: boolean }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const { onClose, sheet } = useCloseVisit();
  const [all, setAll] = useState(false);
  const year = branchToday(business.timezone).slice(0, 4);
  return (
    <View style={styles.list}>
      {(all ? items : items.slice(0, FIRST)).map((a) => {
        const when = dates.at(a.scheduled_at, business.timezone, a.business_date.startsWith(year) ? 'EEE d MMM · HH:mm' : 'EEE d MMM yyyy · HH:mm');
        const what = visitServices(a).join(' + ') || t('queue.noServices');
        const title = names ? visitName(a, t('queue.guest')) : [a.pets?.name, what].filter(Boolean).join(' · ');
        return (
          <Card key={a.id} variant="outlined" style={styles.card} testID={`not-closed-${a.id}`}>
            <View style={styles.head}>
              <Text variant="bodyStrong" style={styles.title}>{title}</Text>
              <StatusPill status={a.status} />
            </View>
            <Text color="textSecondary">{when}</Text>
            {names ? <Text color="textSecondary">{[what, a.employees?.full_name].filter(Boolean).join(' · ')}</Text> : null}
            <CloseButtons item={a} onClose={onClose} />
          </Card>
        );
      })}
      {!all && items.length > FIRST ? (
        <Button label={t('notClosed.showAll', { count: items.length })} variant="ghost" size="sm" onPress={() => setAll(true)} testID="not-closed-all" />
      ) : null}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  card: { gap: spacing.sm, alignItems: 'stretch' },
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  title: { flexGrow: 1, flexShrink: 1, flexBasis: 140 },
});
