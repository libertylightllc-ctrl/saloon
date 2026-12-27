/**
 * What a new visit at a pet salon is made of (Release 6): the Pet Parent, the pets with their services and people, the
 * place, the time and the deposit; what is still missing; and saving it. The screen only shows it.
 */
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { chosenAddOns, chosenIds } from '@/features/catalog/addOns';
import { useCatalog } from '@/features/catalog/api';
import type { PickedCustomer } from '@/features/customers/CustomerPicker';
import { useHomeSettings } from '@/features/home/api';
import { useHomeChoice } from '@/features/home/HomeAddressFields';
import type { Place } from '@/features/home/homeBooking';
import { useCreateAppointment, useEmployees } from '@/features/queue/api';
import type { DepositMethod } from '@/features/queue/DepositFields';
import { invalidateBookingLists } from '@/features/queue/messageApi';
import { slotAt } from '@/features/queue/StaffSlots';
import { useRepeat } from '@/features/repeats/useRepeat';
import { branchToday } from '@/lib/branchDay';
import { isBusinessDate } from '@/lib/dates';
import type { Minor } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useToast } from '@/ui';

import { useCustomerPets, usePetSettings } from './api';
import { ANYONE, whoInput, type Who } from './pair';
import { petServices, petVisit, whoDoes, withPet, type Draft, type How } from './petBooking';
import { DEFAULT_PET_SETTINGS, vaccinationState, type Size } from './petRules';
import { usePetTimes, useSavePetVisit } from './visitApi';

export type VisitKind = 'walk_in' | 'booking';

export function useNewPetVisit() {
  const { t } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ kind?: string; customer?: string; customerName?: string; employee?: string; date?: string; at?: string; place?: string }>();
  const { business, branch, role, rules } = useWorkspace();
  const canBook = can(role, 'book');
  const today = branchToday(business.timezone);
  const defaultDeposit = Number((branch.settings as Record<string, unknown>).default_deposit_minor ?? 0) || null;

  const [kind, setKind] = useState<VisitKind>(params.kind === 'booking' && canBook ? 'booking' : 'walk_in');
  const [place, setPlace] = useState<Place>(params.place === 'home' ? 'home' : 'salon');
  const [customer, setCustomer] = useState<PickedCustomer | null>(params.customer ? { id: params.customer, name: params.customerName ?? '' } : null);
  const [guestName, setGuestName] = useState('');
  const [guest, setGuest] = useState<{ size: Size | null; serviceIds: string[]; addOnIds: string[] }>({ size: null, serviceIds: [], addOnIds: [] });
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [howPicked, setHow] = useState<How>('after');
  const [who, setWho] = useState<Who>({ ...ANYONE, employeeId: params.employee || null });
  const [date, setDate] = useState(params.date && isBusinessDate(params.date) && params.date >= today ? params.date : today);
  const [time, setTime] = useState<string | undefined>(params.at || undefined);
  const [deposit, setDeposit] = useState<Minor | null>(defaultDeposit);
  const [method, setMethod] = useState<DepositMethod>('cash');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [saved, setSaved] = useState<{ id: string; name: string } | null>(null);

  const booking = kind === 'booking';
  // At the customer's home (Release 6B): a booking only, one person, one pet after the other.
  const homeReady = useHomeSettings().ready;
  const atHome = booking && homeReady && place === 'home';
  const where: Place = atHome ? 'home' : 'salon';
  const catalog = useCatalog(business.id);
  const employees = useEmployees(branch.id);
  const settings = usePetSettings(business.id).data ?? DEFAULT_PET_SETTINGS;
  const list = useCustomerPets(business.id, customer?.id ?? '', Boolean(customer));
  const pets = (list.data ?? []).filter((p) => p.gone_at === null);
  const services = petServices(catalog.data?.services ?? [], where);
  // A groomer's own booking has one person: them, or whoever takes it.
  const pairs = role !== 'staff' && !atHome;

  // Only what is still there counts: a pet or a service taken away on another device drops out.
  const chosen = drafts.flatMap((d) => {
    const pet = pets.find((p) => p.id === d.petId);
    if (!pet) return [];
    const its = services.filter((s) => d.serviceIds.includes(s.id));
    const addOns = chosenAddOns(its, d.addOnIds);
    const visit = petVisit(its, d.size, pet.coat, where, addOns);
    // The area's minimum order counts the services alone.
    const servicesPrice = petVisit(its, d.size, pet.coat, where).price;
    return [{ ...d, ...visit, pet, its, addOns, servicesPrice, shared: pairs && visit.bath !== null, state: vaccinationState(pet, settings, booking ? date : today) }];
  });
  const several = chosen.length > 1;
  const how: How = several && !atHome ? howPicked : 'after';
  const people = whoDoes(chosen, how, who);
  const complete = chosen.length > 0 && chosen.every((c) => c.its.length > 0);
  const home = useHomeChoice(customer?.id ?? null, chosen.map((c) => c.servicesPrice), atHome);
  const wanted = chosen.map((c, i) => ({
    pet_id: c.pet.id,
    pet_size: c.size,
    service_ids: c.its.map((s) => s.id),
    ...(c.addOns.length ? { option_ids: c.addOns.map((o) => o.id) } : {}),
    ...whoInput(people[i]!, c.shared),
  }));
  const times = usePetTimes(
    branch.id,
    { date, how, pets: wanted.map((w, i) => ({ ...w, pet_coat: chosen[i]!.pet.coat })), home: atHome ? { travel_min: home.travelMin } : null },
    booking && complete,
  );
  const slot = slotAt(times.data, time) ?? null;
  // A walk-in arrives now, so a required vaccination stops it unless a manager writes why.
  const stopped = !booking && chosen.some((c) => c.state.stop);
  const mayLetIn = role === 'owner' || role === 'manager';

  const savePets = useSavePetVisit(branch.id);
  const saveGuest = useCreateAppointment(branch.id);
  const asGuest = !booking && !customer;
  const guestServices = services.filter((s) => guest.serviceIds.includes(s.id));
  const guestAddOns = chosenIds(guestServices, guest.addOnIds);
  const guestShared = pairs && petVisit(guestServices, guest.size, null).bath !== null;
  // One pet's booking, again every few weeks (Release 7).
  const one = booking && wanted.length === 1 && complete && (!atHome || home.ready) ? wanted[0]! : null;
  const repeat = useRepeat(branch.id, one && customer ? { ...one, customer_id: customer.id, pet_coat: chosen[0]!.pet.coat, ...(atHome ? { home: home.input } : {}) } : null, slot?.starts_at ?? null);
  const busy = savePets.isPending || saveGuest.isPending || repeat.save.isPending;
  const ready = asGuest || (complete && (!booking || Boolean(slot)) && (!stopped || (mayLetIn && reason.trim().length >= 3)) && (!atHome || home.ready) && (!repeat.active || repeat.ready));

  const name = customer?.name || guestName.trim() || t('queue.guest');
  const finish = (id: string) => {
    invalidateBookingLists(qc, branch.id);
    if (booking && can(role, 'customerContacts', rules)) return setSaved({ id, name });
    toast(t(booking ? 'queue.toast.booked' : 'queue.toast.walkIn', { name }));
    router.back();
  };
  const submit = () => {
    const note = notes.trim() || null;
    if (asGuest) {
      saveGuest.mutate(
        { kind, guest_name: guestName.trim() || null, service_ids: guest.serviceIds, ...(guestAddOns.length ? { option_ids: guestAddOns } : {}), pet_size: guest.size, notes: note, ...whoInput(who, guestShared) },
        { onSuccess: (id) => finish(id) },
      );
      return;
    }
    if (repeat.active && repeat.chosen && one) {
      repeat.save.mutate(
        {
          booking: { ...one, customer_id: customer!.id, ...(atHome ? { home: home.input } : {}) },
          every_weeks: repeat.every, dates: repeat.chosen, notes: note, deposit_minor: deposit ?? 0, deposit_method: deposit ? method : null,
        },
        { onSuccess: ({ ids }) => finish(ids[0]!) },
      );
      return;
    }
    savePets.mutate(
      {
        kind,
        customer_id: customer!.id,
        how,
        scheduled_at: booking ? slot!.starts_at : null,
        deposit_minor: booking ? (deposit ?? 0) : 0,
        deposit_method: booking && deposit ? method : null,
        let_in_reason: stopped ? reason.trim() : null,
        pets: wanted.map((w) => ({ ...w, notes: note })),
        ...(atHome ? { home: home.input } : {}),
      },
      { onSuccess: (r) => finish(r.ids[0]!) },
    );
  };

  /** The length or the people changed: a time picked before may not fit. One tapped in the calendar stays. */
  const loseTime = () => setTime((at) => (at === params.at ? at : undefined));
  return {
    business, branch, role, today, canBook, settings,
    kind, setKind, booking,
    place, homeReady, atHome, where, home,
    setPlace: (p: Place) => {
      setPlace(p);
      setTime(undefined);
    },
    customer, guestName, setGuestName, asGuest,
    setCustomer: (c: PickedCustomer | null) => {
      setCustomer(c);
      if (c?.id !== customer?.id) setDrafts([]);
    },
    guest, setGuest, guestShared,
    catalog, services, list, pets, employees, drafts, chosen, several, how, complete,
    setHow: (h: How) => {
      setHow(h);
      setTime(undefined);
    },
    who,
    setWho: (w: Who) => {
      setWho(w);
      setTime(undefined);
    },
    change: (petId: string, next: Partial<Draft>) => {
      setDrafts((all) => all.map((d) => (d.petId === petId ? { ...d, ...next } : d)));
      loseTime();
    },
    /** A pet just added is chosen by itself, unless six already are. */
    choose: (petId: string, size: Size | null) => {
      loseTime();
      setDrafts((all) => withPet(all, petId, size));
    },
    toggle: (petId: string, size: Size | null) => {
      loseTime();
      setDrafts((all) =>
        all.some((d) => d.petId === petId)
          ? all.filter((d) => d.petId !== petId)
          : withPet(all, petId, size),
      );
    },
    date,
    setDate: (d: string) => {
      setDate(d);
      setTime(undefined);
    },
    time, setTime, times, slot,
    deposit, setDeposit, method, setMethod, notes, setNotes, reason, setReason, stopped, mayLetIn,
    repeat, saved, ready, busy, submit, error: savePets.error ?? saveGuest.error,
    close: () => router.back(),
  };
}
