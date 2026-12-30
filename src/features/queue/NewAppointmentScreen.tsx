import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { modeConfig } from '@/features/mode/modeConfig';
import { useWorkspace } from '@/features/auth/session';
import { AddOnPicker } from '@/features/catalog/AddOnPicker';
import { addOnsMinutes, addOnsPrice, chosenAddOns } from '@/features/catalog/addOns';
import { useCatalog } from '@/features/catalog/api';
import { freeTimeOf } from '@/features/catalog/freeTime';
import { withPerson } from '@/features/catalog/staffPrices';
import { ServiceChoices } from '@/features/catalog/ServiceChoices';
import { DepositNote } from '@/features/customers/FlagBadges';
import { CustomerPicker, type PickedCustomer } from '@/features/customers/CustomerPicker';
import { useHomeSettings } from '@/features/home/api';
import { HomeAddressFields, useHomeChoice } from '@/features/home/HomeAddressFields';
import { minutesAt, priceAt, servicesAt, type Place } from '@/features/home/homeBooking';
import { useTerms } from '@/features/mode/useTerms';
import { useLocked } from '@/features/plan/locks';
import { Unlocked } from '@/features/plan/PlanLock';
import { RepeatFields } from '@/features/repeats/RepeatFields';
import { useRepeat } from '@/features/repeats/useRepeat';
import { AddTeam } from '@/features/staff/AddTeam';
import { can } from '@/lib/permissions';
import { branchToday } from '@/lib/branchDay';
import { isBusinessDate, shiftBusinessDate } from '@/lib/dates';
import { formatMoney, sum, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import {
  Button,
  Chip,
  DateStrip,
  FormError,
  HeaderBand,
  QueryState,
  Screen,
  SegmentTabs,
  Text,
  TextField,
  useToast,
} from '@/ui';

import { useAvailableSlots, useCreateAppointment, useEmployees, useRooms } from './api';
import { BookingSavedSheet } from './BookingSavedSheet';
import { DepositFields, type DepositMethod } from './DepositFields';
import { invalidateBookingLists } from './messageApi';
import { slotAt, StaffSlots } from './StaffSlots';
import { StaffDayNotice, useStaffDay } from './StaffDayNotice';

type Kind = 'walk_in' | 'booking';

export function NewAppointmentScreen() {
  const { t } = useTranslation();
  const terms = useTerms();
  const router = useRouter();
  const toast = useToast();
  // From the calendar (Release 1): a tap on an empty slot brings the person, the day and the time.
  const params = useLocalSearchParams<{
    kind?: string;
    customer?: string;
    customerName?: string;
    employee?: string;
    date?: string;
    /** The moment it starts. */
    at?: string;
    place?: string;
    /** From the waitlist (Release 7): the services and add-ons asked for. */
    services?: string;
    options?: string;
  }>();
  const { business, branch, role, rules } = useWorkspace();
  const qc = useQueryClient();
  const canBook = can(role, 'book');
  const settings = branch.settings as Record<string, unknown>;
  const today = branchToday(business.timezone);

  const [kind, setKind] = useState<Kind>(params.kind === 'booking' && canBook ? 'booking' : 'walk_in');
  const [place, setPlace] = useState<Place>(params.place === 'home' ? 'home' : 'salon');
  const [customer, setCustomer] = useState<PickedCustomer | null>(
    params.customer ? { id: params.customer, name: params.customerName ?? '' } : null,
  );
  const [guestName, setGuestName] = useState('');
  const [serviceIds, setServiceIds] = useState<string[]>(params.services?.split(',').filter(Boolean) ?? []);
  const [addOnIds, setAddOnIds] = useState<string[]>(params.options?.split(',').filter(Boolean) ?? []);
  const [employeeId, setEmployeeId] = useState<string | null>(params.employee || null);
  const [date, setDate] = useState(params.date && isBusinessDate(params.date) && params.date >= today ? params.date : today);
  const [time, setTime] = useState<string | undefined>(params.at || undefined);
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [deposit, setDeposit] = useState<Minor | null>(Number(settings.default_deposit_minor ?? 0) || null);
  const [method, setMethod] = useState<DepositMethod>('cash');
  const [notes, setNotes] = useState('');
  // A Day Off warned about and booked anyway (Release 2), for this person and day only.
  const [bookAnyway, setBookAnyway] = useState<string | null>(null);

  const catalog = useCatalog(business.id);
  const employees = useEmployees(branch.id);
  const booking = kind === 'booking';
  // At the customer's home (Release 4): a booking only, never a walk-in, with its own prices and times.
  const homeReady = useHomeSettings().ready;
  const atHome = booking && homeReady && place === 'home';
  const where: Place = atHome ? 'home' : 'salon';
  // At the salon a person may have a price and time of their own (Release 7).
  const services = servicesAt((catalog.data?.services ?? []).filter((s) => s.status === 'active' && !s.for_pets), where).map((s) => (atHome ? s : withPerson(s, employeeId)));
  const chosen = services.filter((s) => serviceIds.includes(s.id));
  const addOns = chosenAddOns(chosen, addOnIds);
  const duration = sum(chosen.map((s) => minutesAt(s, where) + s.buffer_min)) + addOnsMinutes(addOns) || 30;
  const needsRoom = !atHome && modeConfig[branch.mode].usesRooms && chosen.some((s) => s.requires_room);
  const rooms = useRooms(branch.id, needsRoom);
  const prices = chosen.map((s) => priceAt(s, where));
  const home = useHomeChoice(customer?.id ?? null, prices, atHome);
  const staffDay = useStaffDay(employeeId, booking ? date : today, !booking);
  const anyway = staffDay.state === 'dayOff' && bookAnyway === `${employeeId}:${booking ? date : today}`;
  // While the colour works, the same person can take someone else (Release 7).
  const locked = useLocked();
  const gap = !atHome && !locked('free_time') ? freeTimeOf(chosen, addOnIds) : null;
  const slots = useAvailableSlots(branch.id, date, duration, employeeId, booking, anyway, atHome ? home.travelMin : 0, gap);
  const create = useCreateAppointment(branch.id);
  // The exact instant of the chosen slot, in the branch's time zone.
  const startsAt = slotAt(slots.data, time)?.starts_at ?? null;
  const booked = {
    customer_id: customer?.id ?? null,
    guest_name: customer ? null : guestName.trim() || null,
    service_ids: chosen.map((s) => s.id),
    ...(addOns.length ? { option_ids: addOns.map((o) => o.id) } : {}),
    employee_id: employeeId,
    room_id: needsRoom ? roomId : null,
    ...(atHome ? { home: home.input } : {}),
  };
  const repeat = useRepeat(branch.id, booking && chosen.length > 0 && (!atHome || home.ready) ? booked : null, startsAt);
  const saving = create.isPending || repeat.save.isPending;
  const ready =
    !saving &&
    (!repeat.active || repeat.ready) &&
    staffDay.state !== 'leaveNow' &&
    (staffDay.state !== 'dayOff' || anyway) &&
    (!booking || (chosen.length > 0 && Boolean(startsAt))) &&
    (!needsRoom || Boolean(roomId)) &&
    (!atHome || home.ready) &&
    (!booking || !deposit || deposit >= 0);

  const submit = () => {
    const more = {
      notes: notes.trim() || null,
      deposit_minor: booking ? (deposit ?? 0) : 0,
      deposit_method: booking && deposit ? method : null,
    };
    const done = (id: unknown) => {
      const name = customer?.name || guestName || t('queue.guest');
      invalidateBookingLists(qc, branch.id);
      // A booking: offer to send the customer the time and their link (Release 1), to logins that see numbers.
      if (booking && typeof id === 'string' && can(role, 'customerContacts', rules)) {
        setSaved({ id, name });
        return;
      }
      toast(t(booking ? 'queue.toast.booked' : 'queue.toast.walkIn', { name }));
      router.back();
    };
    if (repeat.active && repeat.chosen) {
      repeat.save.mutate({ booking: booked, every_weeks: repeat.every, dates: repeat.chosen, ...more }, { onSuccess: ({ ids }) => done(ids[0]) });
      return;
    }
    create.mutate({ kind, ...booked, scheduled_at: booking ? startsAt : null, ...more }, { onSuccess: done });
  };

  return (
    <Screen
      header={<HeaderBand title={t(booking ? 'queue.newBooking' : 'queue.newWalkIn')} onBack />}
      footer={
        <Button
          label={t(booking ? 'queue.book' : 'queue.addToQueue')}
          onPress={submit}
          loading={saving}
          disabled={!ready}
          testID="appointment-submit"
        />
      }
    >
      <View style={styles.body}>
        {canBook ? (
          <SegmentTabs<Kind>
            items={[
              { key: 'walk_in', label: t('queue.walkIn') },
              { key: 'booking', label: t('queue.appointment') },
            ]}
            value={kind}
            onChange={setKind}
            testID="appt-kind"
          />
        ) : null}

        {booking && homeReady ? (
          <SegmentTabs<Place>
            items={[
              { key: 'salon', label: t('homeVisits.places.salon') },
              { key: 'home', label: t('homeVisits.places.home') },
            ]}
            value={place}
            onChange={(p) => {
              setPlace(p);
              setTime(undefined);
            }}
            testID="appt-place"
          />
        ) : null}

        {booking && !atHome && role !== 'staff' ? (
          <Unlocked feature="group_bookings">
            <Button
              label={t('groups.title')}
              icon="users"
              variant="outline"
              onPress={() => router.replace({ pathname: '/appointment/group', params: { date, ...(customer ? { customer: customer.id, customerName: customer.name } : {}) } })}
              testID="appt-group"
            />
          </Unlocked>
        ) : null}

        <Section title={terms.customer}>
          <CustomerPicker value={customer} onChange={setCustomer} guestName={guestName} onGuestName={setGuestName} />
          {booking ? <DepositNote customerId={customer?.id} /> : null}
        </Section>

        <Section title={t('queue.services')}>
          <QueryState query={catalog}>
            {() => (
              <ServiceChoices
                services={services.map((s) => ({ id: s.id, name: s.name, category_id: s.category_id, price: priceAt(s, where) }))}
                categories={catalog.data?.categories ?? []}
                picked={serviceIds}
                onToggle={(id) => setServiceIds(serviceIds.includes(id) ? serviceIds.filter((x) => x !== id) : [...serviceIds, id])}
                testID="pick-service"
              />
            )}
          </QueryState>
          <AddOnPicker services={chosen} picked={addOnIds} onChange={setAddOnIds} />
          {atHome && catalog.data && services.length === 0 ? (
            <Text color="textSecondary">{t('homeVisits.setup.needService')}</Text>
          ) : null}
        </Section>

        {atHome ? (
          <Section title={t('homeVisits.address.title')}>
            {/* A new customer: her own addresses, not the last one's. */}
            <HomeAddressFields state={home} />
          </Section>
        ) : null}

        <Section title={terms.staff}>
          <View style={styles.wrap}>
            <Chip label={terms.anyStaff} selected={employeeId === null} onPress={() => setEmployeeId(null)} />
            {(employees.data ?? []).map((e) => (
              <Chip
                key={e.id}
                label={e.full_name}
                selected={employeeId === e.id}
                onPress={() => setEmployeeId(e.id)}
                testID={`staff-${e.full_name}`}
              />
            ))}
            <AddTeam people={employees.data} />
          </View>
          <StaffDayNotice
            day={staffDay}
            name={(employees.data ?? []).find((e) => e.id === employeeId)?.full_name ?? ''}
            bookAnyway={anyway}
            onBookAnyway={() => setBookAnyway(`${employeeId}:${booking ? date : today}`)}
          />
        </Section>

        {needsRoom ? (
          <Section title={t('queue.room')}>
            <View style={styles.wrap}>
              {(rooms.data ?? []).map((r) => (
                <Chip key={r.id} label={r.name} selected={roomId === r.id} onPress={() => setRoomId(r.id)} testID={`room-${r.name}`} />
              ))}
            </View>
          </Section>
        ) : null}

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
              <QueryState
                query={slots}
                isEmpty={(data) => data.every((s) => !s.available)}
                empty={<Text color="textSecondary">{t('queue.noSlots')}</Text>}
              >
                {(data) => <StaffSlots slots={data} date={date} value={time} onChange={setTime} />}
              </QueryState>
            </Section>
            {/* A repeat: the same visit every few weeks (Release 7). */}
            <RepeatFields repeat={repeat} />
            <DepositFields value={deposit} onChange={setDeposit} method={method} onMethod={setMethod} />
          </>
        ) : null}

        <TextField label={t('queue.notes')} value={notes} onChangeText={setNotes} multiline />
        {chosen.length > 0 ? (
          <Text color="textSecondary">
            {t('queue.summaryLine', { minutes: duration, amount: formatMoney(sum(prices) + addOnsPrice(addOns) + (atHome ? (home.quote.fee ?? 0) : 0)) })}
          </Text>
        ) : null}
        <FormError error={create.error} />
      </View>
      <BookingSavedSheet saved={saved} onDone={() => router.back()} />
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
