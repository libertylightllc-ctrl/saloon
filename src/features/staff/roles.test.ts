import { jobsFor, takesClients } from './roles';

it('a pet salon hires bathers, not nail technicians; every other salon the other way round', () => {
  expect(jobsFor('pets')).toEqual(['staff', 'bather', 'receptionist', 'cashier', 'manager', 'assistant', 'accountant']);
  expect(jobsFor('ladies')).not.toContain('bather');
  expect(jobsFor('gents')).toEqual(expect.arrayContaining(['therapist', 'nail_technician', 'makeup_artist']));
});

it('a job someone already has stays in the list', () => {
  expect(jobsFor('pets', 'therapist')).toContain('therapist');
  expect(jobsFor('gents', 'bather')).toContain('bather');
});

it('a bather is booked for services, a receptionist is not', () => {
  expect([takesClients('bather'), takesClients('staff'), takesClients('receptionist')]).toEqual([true, true, false]);
});
