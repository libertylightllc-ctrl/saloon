/** Put a customer on the waitlist for a day (Release 7): the services, whom they want, the day and the part of it. */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { DAY_PARTS, type DayPart } from '@/features/booking/waitlistApi';
import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import { chosenIds } from '@/features/catalog/addOns';
import { useCatalog } from '@/features/catalog/api';
import { ServiceChoices } from '@/features/catalog/ServiceChoices';
import { withPerson } from '@/features/catalog/staffPrices';
import { CustomerPicker, type PickedCustomer } from '@/features/customers/CustomerPicker';
import { servicesAt } from '@/features/home/homeBooking';
import { Choice, Field } from '@/features/leave/parts';
import { useTerms } from '@/features/mode/useTerms';
import { useCustomerPets } from '@/features/pets/api';
import { petServices } from '@/features/pets/petBooking';
import { servicesFor, type SalePet } from '@/features/pets/petSale';
import { useEmployees } from '@/features/queue/api';
import { AddTeam } from '@/features/staff/AddTeam';
import { takesClients } from '@/features/staff/roles';
import { branchToday } from '@/lib/branchDay';
import { shiftBusinessDate } from '@/lib/dates';
import { spacing } from '@/theme';
import { Button, Chip, DateStrip, FormError, HeaderBand, QueryState, Screen, Text, TextField, useToast } from '@/ui';

import { useAddWaiting } from './api';

/** Two weeks of days, as a new booking shows. */
const DAYS = 14;

export function AddToWaitlistScreen() {
  const { t } = useTranslation();
  const terms = useTerms();
  const toast = useToast();
  const router = useRouter();
  const { business, branch } = useWorkspace();
  const isPets = branch.mode === 'pets';
  const today = branchToday(business.timezone);
  const catalog = useCatalog(business.id);
  const team = useEmployees(branch.id).data;
  const people = (team ?? []).filter((e) => takesClients(e.role_title));
  const add = useAddWaiting(branch.id);

  const [customer, setCustomer] = useState<PickedCustomer | null>(null);
  const [petId, setPetId] = useState<string | null>(null);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [addOnIds, setAddOnIds] = useState<string[]>([]);
  const [employeeId, setEmployeeId] = useState<string | null>(null);
  const [day, setDay] = useState(today);
  const [part, setPart] = useState<DayPart>('any');
  const [note, setNote] = useState('');

  const pets = (useCustomerPets(business.id, customer?.id ?? '', isPets && Boolean(customer)).data ?? []).filter((p) => p.gone_at === null);
  const pet = pets.find((p) => p.id === petId) ?? null;
  const all = catalog.data?.services ?? [];
  const forPet: SalePet | null = pet && { key: pet.id, name: pet.name, petId: pet.id, size: pet.size, coat: pet.coat, appointmentId: null };
  const services = isPets
    ? servicesFor(petServices(all), forPet)
    : servicesAt(all.filter((s) => s.status === 'active' && !s.for_pets), 'salon').map((s) => withPerson(s, employeeId));
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const ready = customer !== null && chosen.length > 0 && (!isPets || pet !== null);

  const save = () =>
    add.mutate(
      {
        customer_id: customer!.id,
        service_ids: chosen.map((s) => s.id),
        option_ids: chosenIds(chosen, addOnIds),
        employee_id: employeeId,
        day,
        part,
        note: note.trim() || null,
        ...(pet ? { pet_name: pet.name, pet_size: pet.size, pet_coat: pet.coat } : {}),
      },
      {
        onSuccess: () => {
          toast(t('waitlist.added', { name: customer!.name }));
          router.back();
        },
      },
    );

  return (
    <Screen
      header={<HeaderBand title={t('waitlist.addTitle')} subtitle={branch.name} onBack />}
      footer={<Button label={t('waitlist.addSave')} disabled={!ready} loading={add.isPending} onPress={save} testID="waitlist-save" />}
    >
      <View style={styles.body}>
        <Field label={terms.customer}>
          <CustomerPicker
            value={customer}
            onChange={(c) => {
              setCustomer(c);
              setPetId(null);
            }}
            guestName=""
            onGuestName={() => undefined}
            guest={false}
          />
        </Field>
        {isPets && customer ? (
          <Field label={t('pets.title')}>
            {pets.length ? (
              <View style={styles.wrap}>
                {pets.map((p) => (
                  <Chip key={p.id} label={p.name} icon="paw" selected={petId === p.id} onPress={() => setPetId(p.id)} testID={`waitlist-pet-${p.name}`} />
                ))}
              </View>
            ) : (
              <Text color="textSecondary">{t('waitlist.noPets')}</Text>
            )}
          </Field>
        ) : null}
        <Field label={t('queue.services')}>
          <QueryState query={catalog}>
            {() => (
              <ServiceChoices
                services={services.map((s) => ({ id: s.id, name: s.name, category_id: s.category_id, price: s.price_minor }))}
                categories={catalog.data?.categories ?? []}
                picked={serviceIds}
                onToggle={(id) => setServiceIds(serviceIds.includes(id) ? serviceIds.filter((x) => x !== id) : [...serviceIds, id])}
                testID="waitlist-service"
              />
            )}
          </QueryState>
        </Field>
        <AddOnPicker services={chosen} picked={addOnIds} onChange={setAddOnIds} />
        <Field label={terms.staff}>
          <View style={styles.wrap}>
            <Chip label={terms.anyStaff} selected={employeeId === null} onPress={() => setEmployeeId(null)} />
            {people.map((e) => (
              <Chip key={e.id} label={e.full_name} selected={employeeId === e.id} onPress={() => setEmployeeId(e.id)} testID={`waitlist-staff-${e.full_name}`} />
            ))}
            <AddTeam people={team} />
          </View>
        </Field>
        <Field label={t('queue.date')}>
          <DateStrip dates={Array.from({ length: DAYS }, (_, i) => shiftBusinessDate(today, i))} value={day} onChange={setDay} />
        </Field>
        <Field label={t('booking.waitlist.when')}>
          <Choice<DayPart> options={DAY_PARTS.map((key) => ({ key, label: t(`waitlist.parts.${key}`) }))} value={part} onChange={setPart} testID="waitlist-part" />
        </Field>
        <TextField label={t('queue.notes')} value={note} onChangeText={setNote} maxLength={300} multiline testID="waitlist-note" />
        <FormError error={add.error} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
