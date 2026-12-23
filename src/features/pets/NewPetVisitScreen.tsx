/**
 * A new visit at a pet grooming salon (Release 6): the Pet Parent, which of their pets, and each pet's services at its
 * size's price. Several pets are saved together, side by side or one after the other. Someone not in the book can still
 * walk in: one pet, priced by its size.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { CustomerPicker, type PickedCustomer } from '@/features/customers/CustomerPicker';
import { useTerms } from '@/features/mode/useTerms';
import { useCreateAppointment, useEmployees } from '@/features/queue/api';
import { BookingSavedSheet } from '@/features/queue/BookingSavedSheet';
import { invalidateBookingLists } from '@/features/queue/messageApi';
import { slotAt, StaffSlots } from '@/features/queue/StaffSlots';
import { branchToday } from '@/lib/branchDay';
import { isBusinessDate, shiftBusinessDate } from '@/lib/dates';
import { formatMoney, sum, type Minor } from '@/lib/money';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { BottomSheet, Button, Chip, DateStrip, FormError, HeaderBand, MoneyInput, QueryState, Screen, SegmentTabs, Text, TextField, useToast } from '@/ui';

import { useCustomerPets, usePetSettings } from './api';
import { groomers, petServices, petVisit, type Draft, type How } from './petBooking';
import { PetForm } from './PetForm';
import { DEFAULT_PET_SETTINGS, vaccinationState, type Size } from './petRules';
import { PetVisitCard } from './PetVisitCard';
import { usePetTimes, useSavePetVisit } from './visitApi';

type Kind = 'walk_in' | 'booking';
type Method = 'cash' | 'card' | 'wallet';
const MOST_PETS = 6;

export function NewPetVisitScreen() {
  const { t } = useTranslation();
  const terms = useTerms();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ kind?: string; customer?: string; customerName?: string; employee?: string; date?: string; at?: string }>();
  const { business, branch, role, rules } = useWorkspace();
  const canBook = can(role, 'book');
  const today = branchToday(business.timezone);
  const defaultDeposit = Number((branch.settings as Record<string, unknown>).default_deposit_minor ?? 0) || null;

  const [kind, setKind] = useState<Kind>(params.kind === 'booking' && canBook ? 'booking' : 'walk_in');
  const [customer, setCustomer] = useState<PickedCustomer | null>(params.customer ? { id: params.customer, name: params.customerName ?? '' } : null);
  const [guestName, setGuestName] = useState('');
  const [guest, setGuest] = useState<{ size: Size | null; serviceIds: string[] }>({ size: null, serviceIds: [] });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [how, setHow] = useState<How>('after');
  const [employeeId, setEmployeeId] = useState<string | null>(params.employee || null);
  const [date, setDate] = useState(params.date && isBusinessDate(params.date) && params.date >= today ? params.date : today);
  const [time, setTime] = useState<string | undefined>(params.at || undefined);
  const [deposit, setDeposit] = useState<Minor | null>(defaultDeposit);
  const [method, setMethod] = useState<Method>('cash');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [adding, setAdding] = useState(false);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);

  const booking = kind === 'booking';
  const catalog = useCatalog(business.id);
  const employees = useEmployees(branch.id);
  const settings = usePetSettings(business.id).data ?? DEFAULT_PET_SETTINGS;
  const list = useCustomerPets(business.id, customer?.id ?? '', Boolean(customer));
  const pets = (list.data ?? []).filter((p) => p.gone_at === null);
  const services = petServices(catalog.data?.services ?? []);

  // Only what is still there counts: a pet or a service taken away on another device drops out.
  const chosen = drafts.flatMap((d) => {
    const pet = pets.find((p) => p.id === d.petId);
    if (!pet) return [];
    const its = services.filter((s) => d.serviceIds.includes(s.id));
    return [{ ...d, pet, its, ...petVisit(its, d.size, pet.coat), state: vaccinationState(pet, settings, booking ? date : today) }];
  });
  const several = chosen.length > 1;
  const staff = groomers(chosen, how, employeeId);
  const complete = chosen.length > 0 && chosen.every((c) => c.its.length > 0);
  const times = usePetTimes(branch.id, { date, how: several ? how : 'after', lengths: chosen.map((c) => c.minutes), staff }, booking && complete);
  const startsAt = slotAt(times.data, time)?.starts_at ?? null;
  // A walk-in arrives now, so a required vaccination stops it unless a manager writes why.
  const stopped = !booking && chosen.some((c) => c.state.stop);
  const mayLetIn = role === 'owner' || role === 'manager';

  const savePets = useSavePetVisit(branch.id);
  const saveGuest = useCreateAppointment(branch.id);
  const asGuest = !booking && !customer;
  const busy = savePets.isPending || saveGuest.isPending;
  const ready = asGuest || (complete && (!booking || Boolean(startsAt)) && (!stopped || (mayLetIn && reason.trim().length >= 3)));

  const name = customer?.name || guestName.trim() || t('queue.guest');
  const finish = (id: string) => {
    invalidateBookingLists(qc, branch.id);
    if (booking && can(role, 'customerContacts', rules)) return setSaved({ id, name });
    toast(t(booking ? 'queue.toast.booked' : 'queue.toast.walkIn', { name }));
    router.back();
  };
  const submit = () => {
    if (asGuest) {
      saveGuest.mutate(
        { kind, guest_name: guestName.trim() || null, service_ids: guest.serviceIds, pet_size: guest.size, employee_id: employeeId, notes: notes.trim() || null },
        { onSuccess: (id) => finish(id) },
      );
      return;
    }
    savePets.mutate(
      {
        kind,
        customer_id: customer!.id,
        how: several ? how : 'after',
        scheduled_at: booking ? startsAt : null,
        deposit_minor: booking ? (deposit ?? 0) : 0,
        deposit_method: booking && deposit ? method : null,
        let_in_reason: stopped ? reason.trim() : null,
        pets: chosen.map((c, i) => ({
          pet_id: c.pet.id,
          pet_size: c.size,
          service_ids: c.its.map((s) => s.id),
          employee_id: staff[i] ?? null,
          notes: notes.trim() || null,
        })),
      },
      { onSuccess: (r) => finish(r.ids[0]!) },
    );
  };

  const change = (petId: string, next: Partial<Draft>) => {
    setDrafts((all) => all.map((d) => (d.petId === petId ? { ...d, ...next } : d)));
    setTime((at) => (at === params.at ? at : undefined)); // the length may have changed: a time picked before may not fit
  };
  const toggle = (petId: string, size: Size | null) => {
    setTime((at) => (at === params.at ? at : undefined));
    setDrafts((all) =>
      all.some((d) => d.petId === petId)
        ? all.filter((d) => d.petId !== petId)
        : all.length < MOST_PETS
          ? [...all, { petId, size, serviceIds: [], employeeId: null }]
          : all,
    );
  };
  const people = (value: string | null, onPick: (id: string | null) => void, testID: string) => (
    <View style={styles.wrap}>
      <Chip label={terms.anyStaff} selected={value === null} onPress={() => onPick(null)} testID={`${testID}-any`} />
      {(employees.data ?? []).map((e) => (
        <Chip key={e.id} label={e.full_name} selected={value === e.id} onPress={() => onPick(e.id)} testID={`${testID}-${e.full_name}`} />
      ))}
    </View>
  );

  return (
    <Screen
      header={<HeaderBand title={t(booking ? 'queue.newBooking' : 'queue.newWalkIn')} onBack />}
      footer={<Button label={t(booking ? 'queue.book' : 'queue.addToQueue')} onPress={submit} loading={busy} disabled={!ready || busy} testID="appointment-submit" />}
    >
      <View style={styles.body}>
        {canBook ? (
          <SegmentTabs<Kind>
            items={[{ key: 'walk_in', label: t('queue.walkIn') }, { key: 'booking', label: t('queue.appointment') }]}
            value={kind}
            onChange={setKind}
            testID="appt-kind"
          />
        ) : null}
        <Section title={t('pets.parent')}>
          <CustomerPicker
            value={customer}
            onChange={(c) => {
              setCustomer(c);
              if (c?.id !== customer?.id) setDrafts([]);
            }}
            guestName={guestName}
            onGuestName={setGuestName}
            guest={!booking}
          />
        </Section>

        <QueryState query={catalog}>
          {() =>
            customer ? (
              <>
                <Section title={t('pets.title')}>
                  <QueryState query={list}>
                    {() => (
                      <View style={styles.wrap}>
                        {pets.map((p) => (
                          <Chip key={p.id} label={p.name} icon="paw" selected={drafts.some((d) => d.petId === p.id)} onPress={() => toggle(p.id, p.size)} testID={`visit-pick-${p.name}`} />
                        ))}
                        {can(role, 'manageCustomers') ? <Chip label={t('pets.add')} icon="plus" onPress={() => setAdding(true)} testID="visit-add-pet" /> : null}
                      </View>
                    )}
                  </QueryState>
                </Section>
                {several ? (
                  <Section title={t('pets.visit.how')}>
                    <SegmentTabs<How>
                      items={[{ key: 'after', label: t('pets.visit.after') }, { key: 'together', label: t('pets.visit.together') }]}
                      value={how}
                      onChange={(h) => {
                        setHow(h);
                        setTime(undefined);
                      }}
                      testID="visit-how"
                    />
                  </Section>
                ) : null}
                {chosen.map((c) => (
                  <PetVisitCard
                    key={c.pet.id}
                    name={c.pet.name}
                    coat={c.pet.coat}
                    warnings={c.pet.warnings}
                    state={c.state}
                    services={services}
                    size={c.size}
                    serviceIds={c.serviceIds}
                    onSize={(size) => change(c.pet.id, { size })}
                    onServices={(serviceIds) => change(c.pet.id, { serviceIds })}
                  >
                    {several && how === 'together' ? (
                      <>
                        <Text variant="bodyStrong">{terms.staff}</Text>
                        {people(c.employeeId, (id) => change(c.pet.id, { employeeId: id }), `staff-${c.pet.name}`)}
                      </>
                    ) : null}
                  </PetVisitCard>
                ))}
              </>
            ) : asGuest ? (
              <PetVisitCard
                name={t('pets.visit.guest')}
                coat={null}
                services={services}
                size={guest.size}
                serviceIds={guest.serviceIds}
                onSize={(size) => setGuest({ ...guest, size })}
                onServices={(serviceIds) => setGuest({ ...guest, serviceIds })}
              />
            ) : null
          }
        </QueryState>

        {several && how === 'together' ? null : (
          <Section title={terms.staff}>
            {people(employeeId, (id) => {
              setEmployeeId(id);
              setTime(undefined);
            }, 'staff')}
          </Section>
        )}

        {booking ? (
          <>
            <Section title={t('queue.date')}>
              <DateStrip
                dates={Array.from({ length: 14 }, (_, i) => shiftBusinessDate(today, i))}
                value={date}
                onChange={(d) => {
                  setDate(d);
                  setTime(undefined);
                }}
              />
            </Section>
            <Section title={t('queue.time')}>
              {complete ? (
                <QueryState query={times} isEmpty={(d) => d.length === 0} empty={<Text color="textSecondary">{t('queue.noSlots')}</Text>}>
                  {(d) => <StaffSlots slots={d} date={date} value={time} onChange={setTime} />}
                </QueryState>
              ) : (
                <Text color="textSecondary">{t('pets.visit.chooseFirst')}</Text>
              )}
            </Section>
            <Section title={t('queue.deposit')}>
              <MoneyInput label={t('queue.depositAmount')} value={deposit} onChange={setDeposit} hint={several ? t('pets.visit.oneDeposit') : undefined} testID="deposit" />
              {deposit ? (
                <SegmentTabs<Method>
                  items={(['cash', 'card', 'wallet'] as const).map((key) => ({ key, label: t(`sale.methods.${key}`) }))}
                  value={method}
                  onChange={setMethod}
                  testID="deposit-method"
                />
              ) : null}
            </Section>
          </>
        ) : null}

        {stopped ? (
          <Section title={t('errors.vaccination_needed')}>
            {mayLetIn ? <TextField label={t('pets.visit.reason')} value={reason} onChangeText={setReason} maxLength={300} testID="let-in-reason" /> : null}
          </Section>
        ) : null}
        <TextField label={t('queue.notes')} value={notes} onChangeText={setNotes} multiline />
        {several && complete ? (
          <Text variant="bodyStrong" testID="visit-total">
            {t('queue.summaryLine', {
              minutes: how === 'together' ? Math.max(...chosen.map((c) => c.minutes)) : sum(chosen.map((c) => c.minutes)),
              amount: formatMoney(sum(chosen.map((c) => c.price))),
            })}
          </Text>
        ) : null}
        <FormError error={savePets.error ?? saveGuest.error} />
      </View>
      <BottomSheet open={adding} onClose={() => setAdding(false)} title={t('pets.add')} snapPoints={['92%']}>
        {adding && customer ? <PetForm customerId={customer.id} pet={null} settings={settings} onDone={() => setAdding(false)} /> : null}
      </BottomSheet>
      <BookingSavedSheet saved={saved} onDone={() => router.back()} />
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
