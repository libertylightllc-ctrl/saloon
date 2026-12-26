import type { Appointment } from './api';
import { addOnsOf, isRequest, visitPrice, visitServices } from './visitServices';

const visit = {
  appointment_services: [
    { id: '1', service_id: 'cut', name_snapshot: 'Haircut', price_minor: 5000, duration_min: 30 },
    { id: '2', service_id: 'shave', name_snapshot: 'Shave', price_minor: 3000, duration_min: 20 },
  ],
  appointment_options: [{ id: 'o', service_id: 'cut', option_id: 'long', name_snapshot: 'Long Hair', price_minor: 2000, minutes: 15 }],
} as unknown as Appointment;

it('names the add-ons with their service and counts them in the price', () => {
  expect(visitServices(visit)).toEqual(['Haircut (Long Hair)', 'Shave']);
  expect(visitPrice(visit)).toBe(10000);
  expect(addOnsOf(visit, 'shave')).toEqual([]);
  expect(visitPrice({ ...visit, appointment_options: [] })).toBe(8000);
});

it('knows a request from a booking', () => {
  expect(isRequest({ status: 'booked', approval: 'waiting' })).toBe(true);
  expect(isRequest({ status: 'booked', approval: 'approved' })).toBe(false);
  expect(isRequest({ status: 'booked', approval: null })).toBe(false);
  expect(isRequest({ status: 'cancelled', approval: 'waiting' })).toBe(false);
});
