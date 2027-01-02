/**
 * Group Booking (Release 7 A-2): one customer books for up to six guests, at the same time or one after the other. Each
 * guest has a first name, services and a person. Saved together, with one link for the customer. At the salon only.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import { ServiceChoices } from '@/features/catalog/ServiceChoices';
import { DepositNote } from '@/features/customers/FlagBadges';
import { CustomerPicker } from '@/features/customers/CustomerPicker';
import { useTerms } from '@/features/mode/useTerms';
import { BookingSavedSheet } from '@/features/queue/BookingSavedSheet';
import { DepositFields } from '@/features/queue/DepositFields';
import { StaffSlots } from '@/features/queue/StaffSlots';
import { AddTeam } from '@/features/staff/AddTeam';
import { shiftBusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, Chip, DateStrip, FormError, HeaderBand, QueryState, Screen, SegmentTabs, Text, TextField } from '@/ui';

import { GuestCard } from './GuestCard';
import { TEAM_MOST, type GuestHow } from './guests';
import { useGroupBooking } from './useGroupBooking';

export function GroupBookingScreen() {
  const { t } = useTranslation();
  const terms = useTerms();
  const v = useGroupBooking();
  return (
    <Screen
      header={<HeaderBand title={t('groups.title')} onBack />}
      footer={<Button label={t('queue.book')} onPress={v.submit} loading={v.busy} disabled={!v.ready || v.busy} testID="group-submit" />}
    >
      <View style={styles.body}>
        <Text color="textSecondary">{t('groups.intro', { count: TEAM_MOST })}</Text>
        <Section title={t('groups.booker')}>
          <CustomerPicker value={v.customer} onChange={v.setCustomer} guestName="" onGuestName={() => undefined} guest={false} />
          <DepositNote customerId={v.customer?.id} />
        </Section>
        <Section title={t('groups.how')}>
          <SegmentTabs<GuestHow>
            items={[{ key: 'together', label: t('groups.together') }, { key: 'after', label: t('groups.after') }]}
            value={v.how}
            onChange={v.setHow}
            testID="group-how"
          />
        </Section>
        <QueryState query={v.catalog}>
          {(catalog) => (
            <>
              {v.visits.map(({ guest: g, services, its }, i) => (
                <GuestCard key={g.key} n={i + 1} name={g.name} onName={(name) => v.change(g.key, { name })} onRemove={v.remove ? () => v.remove?.(g.key) : undefined}>
                  <ServiceChoices
                    services={services.map((s) => ({ id: s.id, name: s.name, category_id: s.category_id, price: s.price_minor }))}
                    categories={catalog.categories}
                    picked={g.serviceIds}
                    onToggle={(id) => v.change(g.key, { serviceIds: g.serviceIds.includes(id) ? g.serviceIds.filter((x) => x !== id) : [...g.serviceIds, id] })}
                    testID={`guest-${i + 1}-service`}
                  />
                  <AddOnPicker services={its} picked={g.addOnIds} onChange={(addOnIds) => v.change(g.key, { addOnIds })} testID={`guest-${i + 1}-add-on`} />
                  <Text variant="bodyStrong">{terms.staff}</Text>
                  <View style={styles.wrap}>
                    <Chip label={terms.anyStaff} selected={g.employeeId === null} onPress={() => v.change(g.key, { employeeId: null })} testID={`guest-${i + 1}-staff-any`} />
                    {(v.employees.data ?? []).map((e) => (
                      <Chip key={e.id} label={e.full_name} selected={g.employeeId === e.id} onPress={() => v.change(g.key, { employeeId: e.id })} testID={`guest-${i + 1}-staff-${e.full_name}`} />
                    ))}
                    {i === 0 ? <AddTeam people={v.employees.data} /> : null}
                  </View>
                </GuestCard>
              ))}
              {v.add ? <Button label={t('groups.add')} icon="userPlus" variant="outline" onPress={v.add} testID="group-add-guest" /> : null}
            </>
          )}
        </QueryState>

        <Section title={t('queue.date')}>
          <DateStrip dates={Array.from({ length: 30 }, (_, i) => shiftBusinessDate(v.today, i))} value={v.date} onChange={v.setDate} />
        </Section>
        <Section title={t('queue.time')}>
          {!v.complete ? (
            <Text color="textSecondary">{t('groups.pickFirst')}</Text>
          ) : v.same ? (
            <Text color="primaryText" testID="group-same">{t('groups.same')}</Text>
          ) : (
            <QueryState query={v.times} isEmpty={(d) => d.length === 0} empty={<Text color="textSecondary" testID="group-no-times">{t('groups.noTimes')}</Text>}>
              {(d) => <StaffSlots slots={d} date={v.date} value={v.time} onChange={v.setTime} />}
            </QueryState>
          )}
        </Section>
        {v.takesDeposit ? <DepositFields value={v.deposit} onChange={v.setDeposit} method={v.method} onMethod={v.setMethod} hint={t('groups.oneDeposit')} /> : null}
        <TextField label={t('queue.notes')} value={v.notes} onChangeText={v.setNotes} multiline />
        {v.complete ? (
          <Text variant="bodyStrong" testID="group-total">
            {`${t('groups.count', { count: v.visits.length })} · ${t('queue.summaryLine', { minutes: v.minutes, amount: formatMoney(v.price) })}`}
          </Text>
        ) : null}
        <FormError error={v.error} />
      </View>
      <BookingSavedSheet saved={v.saved} onDone={v.close} />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text variant="bodyStrong">{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  section: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
