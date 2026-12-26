/** The services of a booked visit with their add-ons (Release 7): the words and the price every list shows. Pure; tested. */
import { withAddOnNames } from '@/features/catalog/addOns';
import { sum, type Minor } from '@/lib/money';

import type { Appointment } from './api';

type Visit = Pick<Appointment, 'appointment_services' | 'appointment_options'>;

/** The add-ons booked with one service. */
export const addOnsOf = (visit: Visit, serviceId: string | null) =>
  serviceId === null ? [] : (visit.appointment_options ?? []).filter((o) => o.service_id === serviceId);

/** "Haircut (Long, Wash)" for each service. */
export const visitServices = (visit: Visit): string[] =>
  visit.appointment_services.map((s) => withAddOnNames(s.name_snapshot, addOnsOf(visit, s.service_id).map((o) => ({ name: o.name_snapshot }))));

export const visitPrice = (visit: Visit): Minor =>
  sum([...visit.appointment_services, ...(visit.appointment_options ?? [])].map((s) => s.price_minor));

/** Release 7: an online booking the salon has yet to confirm. */
export const isRequest = (a: Pick<Appointment, 'status' | 'approval'> | null | undefined) => a?.status === 'booked' && a.approval === 'waiting';
