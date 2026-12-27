/**
 * Paying for pets (Release 6): the arrived pets of one booking on one bill, each line for its own pet at its size's price;
 * or a sale without a booking, for one of the customer's pets or for a pet of a size.
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';

import type { Service } from '@/features/catalog/api';
import { isGuestVisit } from '@/features/groups/guests';
import { keys } from '@/features/live/useLiveSync';
import { isWith } from '@/features/queue/actions';
import { APPOINTMENT_SELECT, type Appointment } from '@/features/queue/api';
import { type Place } from '@/features/home/homeBooking';
import type { BasketLine } from '@/features/sale/basket';
import { bookedAddOns } from '@/features/sale/saleAddOns';
import { supabase } from '@/lib/supabase';

import { petPrice } from './petBooking';
import type { Coat, Size } from './petRules';

/** Who a line at the till is for. */
export interface SalePet {
  /** Tells its lines from the other pets' ("Bath" for Rex and "Bath" for Luna are two lines). */
  key: string;
  name: string | null;
  petId: string | null;
  size: Size | null;
  coat: Coat | null;
  /** Its booking, when it has one: that is where the price and the groomer come from. */
  appointmentId: string | null;
  /** Who does it, when the booking says so. */
  groomerId?: string | null;
  /** Who baths it, when two people share the visit (Release 6B). */
  batherId?: string | null;
  /** A guest of a group booking (Release 7), at any other salon than a pet salon. */
  guest?: boolean;
}

export const petOfVisit = (a: Pick<Appointment, 'id' | 'pet_id' | 'pet_size' | 'pet_coat' | 'pets' | 'employee_id' | 'bather_id'>): SalePet => ({
  key: a.id,
  name: a.pets?.name ?? null,
  petId: a.pet_id,
  size: a.pet_size,
  coat: a.pet_coat,
  appointmentId: a.id,
  groomerId: a.employee_id,
  batherId: a.bather_id,
});

/** Who a booking's lines are for: its pet, or its guest. On one bill for several, each guest keeps their own person. */
export const saleForOf = (a: Appointment, several: boolean): SalePet =>
  isGuestVisit(a)
    ? { key: a.id, name: a.customer_name, petId: null, size: null, coat: null, appointmentId: a.id, guest: true, groomerId: several ? a.employee_id : null }
    : petOfVisit(a);

/** The line key of a service for this pet; without a pet, the service itself. */
export const petLineKey = (serviceId: string, pet: SalePet | null | undefined) => (pet ? `${pet.key}:${serviceId}` : serviceId);

/** What the bookings say: every service of every pet, at the price booked. */
export const visitLines = (visits: readonly Appointment[]): BasketLine[] =>
  visits.flatMap((a) => {
    const pet = saleForOf(a, visits.length > 1);
    return a.appointment_services.map((s) => ({
      key: petLineKey(s.service_id, pet),
      kind: 'service' as const,
      serviceId: s.service_id,
      name: s.name_snapshot,
      unitPriceMinor: s.price_minor,
      qty: 1,
      booked: true,
      ...bookedAddOns(a, s.service_id),
      pet,
    }));
  });

/**
 * A sale at a pet salon with nobody for its services pays nobody commission, so checkout asks who groomed. Several bookings
 * paid together each keep the groomer of their own booking; only the ones without one count then.
 */
export const groomerMissing = (lines: readonly BasketLine[], chosen: string | null, together: boolean): boolean =>
  chosen === null &&
  lines.some((l) => (l.kind === 'service' || (l.kind === 'custom' && l.category !== 'product')) && !(together && l.pet?.groomerId));

/** The services at this pet's prices, for the grid. */
export const servicesFor = (services: readonly Service[], pet: SalePet | null, place: Place = 'salon'): Service[] =>
  services.map((s) => {
    const p = petPrice(s, pet?.size ?? null, pet?.coat ?? null, place);
    return { ...s, price_minor: p.price, duration_min: s.duration_min === null && !p.minutes ? null : p.minutes };
  });

/** The arrived, unpaid pets of a booking's group: this one, and those that came with it. */
function useArrivedTogether(appt: Appointment | undefined, me: string | null) {
  return useQuery({
    enabled: Boolean(appt?.group_id),
    queryKey: [...keys.appointments(appt?.branch_id ?? ''), 'pay-together', appt?.id],
    queryFn: async (): Promise<Appointment[]> => {
      const { data, error } = await supabase
        .from('appointments')
        .select(APPOINTMENT_SELECT)
        .eq('group_id', appt!.group_id!)
        .in('status', ['waiting', 'in_progress'])
        .order('scheduled_at')
        .order('customer_name')
        .order('id');
      if (error) throw error;
      // A groomer's sale is in their own name: only their own pets.
      return (data as unknown as Appointment[]).filter((a) => a.id === appt!.id || !me || a.employee_id === null || isWith(a, me));
    },
  });
}

export function usePetSale(appt: Appointment | undefined, me: string | null) {
  const together = useArrivedTogether(appt, me);
  const [alone, setAlone] = useState(false);
  const found = together.data ?? [];
  const all = appt && found.some((a) => a.id === appt.id) ? found : appt ? [appt] : [];
  const visits = alone && appt ? all.filter((a) => a.id === appt.id) : all;
  return {
    /** Known, so the basket can be filled. */
    ready: !appt?.group_id || !together.isPending,
    visits,
    /** The other pets that could be on this bill. */
    others: all.filter((a) => a.id !== appt?.id),
    alone,
    setAlone,
    /** More than one booking is paid: create_sale takes them together. */
    ids: visits.length > 1 ? visits.map((a) => a.id) : null,
    deposit: visits.reduce((n, a) => n + (a.deposit_status === 'held' ? a.deposit_minor : 0), 0),
  };
}
