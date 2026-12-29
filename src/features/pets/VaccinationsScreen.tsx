/** Vaccinations ending this month or next (Release 6): who to remind, each from the salon's own WhatsApp. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { salonName, whatsAppUrl } from '@/features/queue/bookingMessage';
import { waNumber } from '@/features/sales/whatsappText';
import { branchMonth, branchToday } from '@/lib/branchDay';
import { dialCodeOf } from '@/lib/countries';
import { shiftMonth } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, EmptyState, FormError, HeaderBand, ListRow, QueryState, Screen, SegmentTabs, StatusPill, Text } from '@/ui';

import { dueMessage, useLogVaccinationMessage, useVaccinationsDue, type VaccinationDue } from './dueApi';

export function VaccinationsScreen() {
  const { t } = useTranslation();
  const { business, branch } = useWorkspace();
  const [tab, setTab] = useState<'this' | 'next'>('this');
  const now = branchMonth(business.timezone);
  const due = useVaccinationsDue(business.id, branch.id, tab === 'this' ? now : shiftMonth(now, 1), branch.receipt_language);
  const log = useLogVaccinationMessage(business.id);
  return (
    <Screen
      header={
        <HeaderBand title={t('pets.due.title')} onBack>
          <SegmentTabs
            items={[
              { key: 'this', label: t('pets.due.thisMonth') },
              { key: 'next', label: t('pets.due.nextMonth') },
            ]}
            value={tab}
            onChange={setTab}
            testID="due"
          />
        </HeaderBand>
      }
    >
      <View style={styles.stack}>
        <FormError error={log.error} />
        <QueryState query={due} isEmpty={(rows) => rows.length === 0} empty={<EmptyState illustration="no-results" icon="syringe" message={t('pets.due.none')} hint={t('emptyHint.vaccinations')} />}>
          {(rows) => (
            <View style={styles.stack}>
              {rows.map((row) => (
                <DueRow key={row.id} row={row} onSent={() => log.mutate(row.id)} />
              ))}
            </View>
          )}
        </QueryState>
      </View>
    </Screen>
  );
}

function DueRow({ row, onSent }: { row: VaccinationDue; onSent: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business, branch } = useWorkspace();
  const to = waNumber(row.phone, dialCodeOf(business.country_code));
  return (
    <View style={styles.due} testID={`due-${row.pet_name}-${row.name}`}>
      <ListRow
        title={`${row.pet_name} · ${row.name}`}
        meta={[row.customer_name, t('pets.vaccines.untilDay', { date: dates.day(row.expires_on, 'd MMM yyyy') })]}
        badges={row.expires_on < branchToday(business.timezone) ? <StatusPill status="expired" /> : undefined}
        chevron
        onPress={() => router.push(`/customers/${row.customer_id}`)}
      />
      <Button
        label={t('pets.due.send')}
        icon="messageCircle"
        variant={row.reminded_at ? 'secondary' : 'primary'}
        disabled={!to}
        onPress={() => {
          const salon = salonName({ business_name: business.name, branch_name: branch.name });
          void Linking.openURL(whatsAppUrl(to, dueMessage(row, salon, branch.receipt_language)));
          onSent();
        }}
        testID={`due-send-${row.pet_name}`}
      />
      {to ? null : (
        <Text variant="small" color="textSecondary">
          {t('bookingMessage.noPhone')}
        </Text>
      )}
      {row.reminded_at ? (
        <Text variant="small" color="textSecondary" testID={`due-reminded-${row.pet_name}`}>
          {t('pets.due.reminded', { when: dates.when(row.reminded_at, business.timezone) })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.xl },
  due: { gap: spacing.sm },
});
