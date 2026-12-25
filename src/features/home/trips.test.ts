import type { HomeVisit } from './api';
import { alsoDone, trips } from './trips';

const visit = (id: string, more: Partial<HomeVisit> = {}) =>
  ({ id, group_id: null, status: 'booked', scheduled_at: '2026-12-29T06:00:00Z', fee_minor: 0, done_at: null, on_my_way_at: null, ...more }) as HomeVisit;

it('the pets of one booking are one trip with one fee, in the order they are done', () => {
  const all = [
    visit('milo', { group_id: 'g', scheduled_at: '2026-12-29T06:45:00Z' }),
    visit('luna', { group_id: 'g', fee_minor: 3_000 }),
    visit('rex', { fee_minor: 2_000 }),
  ];
  const [one, two] = trips(all);
  expect(one).toMatchObject({ key: 'g', startsAt: '2026-12-29T06:00:00Z', fee: 3_000 });
  expect(one!.visits.map((v) => v.id)).toEqual(['luna', 'milo']);
  expect(two).toMatchObject({ key: 'rex', fee: 2_000 });
});

it('its step is the one of the pet that is least far, and Done counts for every pet still being groomed', () => {
  const going = { group_id: 'g', status: 'in_progress' as const };
  const [trip] = trips([visit('a', { ...going, done_at: 'x' }), visit('b', going), visit('c', going)]);
  expect(trip!.lead.id).toBe('b');
  expect(alsoDone(trip!)).toEqual(['c']);
  expect(trips([visit('a', { ...going, status: 'completed' }), visit('b', { group_id: 'g' })])[0]!.lead.id).toBe('b');
});
