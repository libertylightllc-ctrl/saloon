import { freeProblem, freeTimeOf } from './freeTime';

const colour = { id: 'c', name: 'Colour', duration_min: 90, free_after_min: 30, free_min: 40 };
const cut = { id: 'h', name: 'Haircut', duration_min: 30, free_after_min: null, free_min: null };

describe('free time inside a service', () => {
  it('a visit without any has none', () => expect(freeTimeOf([cut])).toBeNull());
  it('is that of the service that has it, whatever comes with it', () => expect(freeTimeOf([cut, colour])).toEqual({ after: 30, free: 40 }));
  it('is the longest when two have one', () =>
    expect(freeTimeOf([colour, { ...colour, id: 'm', name: 'Mask', free_after_min: 10, free_min: 50 }])).toEqual({ after: 10, free: 50 }));
  it('starts later when its own add-ons take time', () => {
    const long = { ...colour, options: [{ id: 'g', name: 'Length', pick: 'one' as const, required: false, items: [{ id: 'o', name: 'Long', price_minor: 0, minutes: 15 }] }] };
    expect(freeTimeOf([long], ['o'])).toEqual({ after: 45, free: 40 });
    expect(freeTimeOf([long], [])).toEqual({ after: 30, free: 40 });
  });
  it('is left out for a person who does the service faster than it needs', () => expect(freeTimeOf([{ ...colour, duration_min: 70 }])).toBeNull());
  it('needs both numbers, a time for the service, and work after it', () => {
    expect(freeProblem({ after: null, free: null, online: true }, 0)).toBeNull();
    expect(freeProblem({ after: 30, free: null, online: true }, 90)).toBe('both');
    expect(freeProblem({ after: 30, free: 40, online: true }, 0)).toBe('needTime');
    expect(freeProblem({ after: 30, free: 60, online: true }, 90)).toBe('tooLong');
    expect(freeProblem({ after: 30, free: 40, online: true }, 90)).toBeNull();
  });
});
