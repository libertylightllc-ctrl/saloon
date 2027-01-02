/**
 * A new visit at a pet grooming salon (Release 6): the Pet Parent, which of their pets, and each pet's services at its
 * size's price. Several pets are saved together, side by side or one after the other, at the salon or in one visit to
 * their home (Release 6B). Someone not in the book can still walk in: one pet, priced by its size.
 */
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { DepositNote } from '@/features/customers/FlagBadges';
import { CustomerPicker } from '@/features/customers/CustomerPicker';
import { HomeAddressFields } from '@/features/home/HomeAddressFields';
import type { Place } from '@/features/home/homeBooking';
import { useTerms } from '@/features/mode/useTerms';
import { BookingSavedSheet } from '@/features/queue/BookingSavedSheet';
import { DepositFields } from '@/features/queue/DepositFields';
import { StaffSlots } from '@/features/queue/StaffSlots';
import { RepeatFields } from '@/features/repeats/RepeatFields';
import { AddTeam } from '@/features/staff/AddTeam';
import { shiftBusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, DateStrip, FormError, HeaderBand, QueryState, Screen, SegmentTabs, Text, TextField } from '@/ui';

import { PairPicker } from './PairPicker';
import { PairTimes } from './PairTimes';
import { offsets, type How } from './petBooking';
import { PetForm } from './PetForm';
import type { Size } from './petRules';
import { PetVisitCard } from './PetVisitCard';
import { useNewPetVisit, type VisitKind } from './useNewPetVisit';

export function NewPetVisitScreen() {
  const { t } = useTranslation();
  const terms = useTerms();
  const v = useNewPetVisit();
  const [adding, setAdding] = useState(false);
  const { booking, several, how, chosen, atHome } = v;
  const added = (petId: string, size: Size | null) => {
    setAdding(false);
    v.choose(petId, size);
  };
  const together = several && how === 'together';
  const staff = v.employees.data ?? [];
  const starts = offsets(chosen.map((c) => c.minutes), how);
  const startOf = (i: number) => (v.slot ? new Date(new Date(v.slot.starts_at).getTime() + starts[i]! * 60_000).toISOString() : null);

  return (
    <Screen
      header={<HeaderBand title={t(booking ? 'queue.newBooking' : 'queue.newWalkIn')} onBack />}
      footer={<Button label={t(booking ? 'queue.book' : 'queue.addToQueue')} onPress={v.submit} loading={v.busy} disabled={!v.ready || v.busy} testID="appointment-submit" />}
    >
      <View style={styles.body}>
        {v.canBook ? (
          <SegmentTabs<VisitKind>
            items={[{ key: 'walk_in', label: t('queue.walkIn') }, { key: 'booking', label: t('queue.appointment') }]}
            value={v.kind}
            onChange={v.setKind}
            testID="appt-kind"
          />
        ) : null}
        {booking && v.homeReady ? (
          <SegmentTabs<Place>
            items={[{ key: 'salon', label: t('homeVisits.places.salon') }, { key: 'home', label: t('homeVisits.places.home') }]}
            value={v.place}
            onChange={v.setPlace}
            testID="appt-place"
          />
        ) : null}
        <Section title={t('pets.parent')}>
          <CustomerPicker value={v.customer} onChange={v.setCustomer} guestName={v.guestName} onGuestName={v.setGuestName} guest={!booking} />
          {booking ? <DepositNote customerId={v.customer?.id} /> : null}
        </Section>

        <QueryState query={v.catalog}>
          {() =>
            v.customer ? (
              <>
                <Section title={t('pets.title')}>
                  <QueryState query={v.list}>
                    {() => (
                      <View style={styles.wrap}>
                        {v.pets.map((p) => (
                          <Chip key={p.id} label={p.name} icon="paw" selected={v.drafts.some((d) => d.petId === p.id)} onPress={() => v.toggle(p.id, p.size)} testID={`visit-pick-${p.name}`} />
                        ))}
                        {can(v.role, 'manageCustomers') ? <Chip label={t('pets.add')} icon="plus" onPress={() => setAdding(true)} testID="visit-add-pet" /> : null}
                      </View>
                    )}
                  </QueryState>
                  {atHome && v.services.length === 0 ? <Text color="textSecondary">{t('homeVisits.setup.needService')}</Text> : null}
                </Section>
                {several && !atHome ? (
                  <Section title={t('pets.visit.how')}>
                    <SegmentTabs<How>
                      items={[{ key: 'after', label: t('pets.visit.after') }, { key: 'together', label: t('pets.visit.together') }]}
                      value={how}
                      onChange={v.setHow}
                      testID="visit-how"
                    />
                  </Section>
                ) : null}
                {chosen.map((c, i) => (
                  <PetVisitCard
                    key={c.pet.id}
                    name={c.pet.name}
                    coat={c.pet.coat}
                    warnings={c.pet.warnings}
                    state={c.state}
                    services={v.services}
                    categories={v.catalog.data?.categories ?? []}
                    size={c.size}
                    serviceIds={c.serviceIds}
                    addOnIds={c.addOnIds}
                    place={v.where}
                    onSize={(size) => v.change(c.pet.id, { size })}
                    onServices={(serviceIds) => v.change(c.pet.id, { serviceIds })}
                    onAddOns={(addOnIds) => v.change(c.pet.id, { addOnIds })}
                  >
                    {together ? (
                      <>
                        <Text variant="bodyStrong">{c.shared ? t('pets.pair.who') : terms.staff}</Text>
                        <PairPicker value={c.who} onChange={(who) => v.change(c.pet.id, { who })} people={staff} shared={c.shared} walkIn={!booking} testID={`staff-${c.pet.name}`} />
                        {i === 0 ? <AddTeam people={v.employees.data} /> : null}
                      </>
                    ) : null}
                    {booking ? <PairTimes person={v.slot?.people?.[i]} startsAt={startOf(i)} minutes={c.minutes} people={staff} testID={`visit-who-${c.pet.name}`} /> : null}
                  </PetVisitCard>
                ))}
              </>
            ) : v.asGuest ? (
              <PetVisitCard
                name={t('pets.visit.guest')}
                coat={null}
                services={v.services}
                categories={v.catalog.data?.categories ?? []}
                size={v.guest.size}
                serviceIds={v.guest.serviceIds}
                addOnIds={v.guest.addOnIds}
                onSize={(size) => v.setGuest({ ...v.guest, size })}
                onServices={(serviceIds) => v.setGuest({ ...v.guest, serviceIds })}
                onAddOns={(addOnIds) => v.setGuest({ ...v.guest, addOnIds })}
              />
            ) : null
          }
        </QueryState>

        {atHome && v.customer ? (
          <Section title={t('homeVisits.address.title')}>
            <HomeAddressFields state={v.home} />
            <Text variant="small" color="textSecondary">
              {t('pets.van.oneVisit')}
            </Text>
          </Section>
        ) : null}

        {together ? null : (
          <Section title={v.guestShared || chosen.some((c) => c.shared) ? t('pets.pair.who') : terms.staff}>
            <PairPicker value={v.who} onChange={v.setWho} people={staff} shared={v.asGuest ? v.guestShared : chosen.some((c) => c.shared)} walkIn={!booking} testID="staff" />
            <AddTeam people={v.employees.data} />
          </Section>
        )}

        {booking ? (
          <>
            <Section title={t('queue.date')}>
              <DateStrip dates={Array.from({ length: 14 }, (_, i) => shiftBusinessDate(v.today, i))} value={v.date} onChange={v.setDate} />
            </Section>
            <Section title={t('queue.time')}>
              {v.complete ? (
                <QueryState query={v.times} isEmpty={(d) => d.length === 0} empty={<Text color="textSecondary">{t('queue.noSlots')}</Text>}>
                  {(d) => <StaffSlots slots={d} date={v.date} value={v.time} onChange={v.setTime} />}
                </QueryState>
              ) : (
                <Text color="textSecondary">{t('pets.visit.chooseFirst')}</Text>
              )}
            </Section>
            {/* One pet's booking can repeat (Release 7). */}
            {chosen.length === 1 ? <RepeatFields repeat={v.repeat} /> : null}
            {v.takesDeposit ? <DepositFields value={v.deposit} onChange={v.setDeposit} method={v.method} onMethod={v.setMethod} hint={several ? t('pets.visit.oneDeposit') : undefined} /> : null}
          </>
        ) : null}

        {v.stopped ? (
          <Section title={t('errors.vaccination_needed')}>
            {v.mayLetIn ? <TextField label={t('pets.visit.reason')} value={v.reason} onChangeText={v.setReason} maxLength={300} testID="let-in-reason" /> : null}
          </Section>
        ) : null}
        <TextField label={t('queue.notes')} value={v.notes} onChangeText={v.setNotes} multiline />
        {(several || atHome) && v.complete ? (
          <Text variant="bodyStrong" testID="visit-total">
            {t('queue.summaryLine', {
              minutes: how === 'together' ? Math.max(...chosen.map((c) => c.minutes)) : sum(chosen.map((c) => c.minutes)),
              amount: formatMoney(sum(chosen.map((c) => c.price)) + (atHome ? (v.home.quote.fee ?? 0) : 0)),
            })}
          </Text>
        ) : null}
        <FormError error={v.error} />
      </View>
      <BottomSheet open={adding} onClose={() => setAdding(false)} title={t('pets.add')} snapPoints={['92%']}>
        {adding && v.customer ? <PetForm customerId={v.customer.id} pet={null} settings={v.settings} onDone={added} /> : null}
      </BottomSheet>
      <BookingSavedSheet saved={v.saved} onDone={v.close} />
    </Screen>
  );
}

function Section({ title, children }: { title: string; children?: ReactNode }) {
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
