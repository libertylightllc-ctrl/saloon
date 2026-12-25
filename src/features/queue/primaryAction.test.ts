import { isWith, pairStep, petOf, primaryAction, takesPayment } from './actions';

describe('primaryAction', () => {
  it('moves a visit along: check in → start → complete', () => {
    expect(primaryAction('booked')).toBe('checkIn');
    expect(primaryAction('waiting')).toBe('start');
    expect(primaryAction('in_progress')).toBe('complete');
    expect(primaryAction('completed')).toBeNull();
  });

  it('offers Complete (which opens checkout) only to people who can take payment', () => {
    expect(primaryAction('in_progress', false)).toBeNull();
    expect(primaryAction('waiting', false)).toBe('start');
  });

  it('moves a home visit along: On My Way → Arrived → the payment, or Done without it', () => {
    const v = { on_my_way_at: null, done_at: null };
    expect(primaryAction('booked', true, v)).toBe('on_my_way');
    expect(primaryAction('booked', true, { ...v, on_my_way_at: 'x' })).toBe('arrived');
    expect(primaryAction('in_progress', true, v)).toBe('complete');
    expect(primaryAction('in_progress', false, v)).toBe('done');
    expect(primaryAction('in_progress', false, { ...v, done_at: 'x' })).toBeNull();
  });

  it('moves a pet along: Ready For Pick-up before the payment, Picked Up after it or when someone else takes it', () => {
    const p = { ready_at: null, picked_up_at: null };
    const ready = { ...p, ready_at: 'x' };
    expect(primaryAction('booked', true, null, p)).toBe('checkIn');
    expect(primaryAction('waiting', true, null, p)).toBe('start');
    expect(primaryAction('in_progress', true, null, p)).toBe('ready');
    expect(primaryAction('in_progress', true, null, ready)).toBe('complete');
    expect(primaryAction('in_progress', false, null, ready)).toBe('pickedUp');
    expect(primaryAction('completed', true, null, p)).toBe('ready');
    expect(primaryAction('completed', true, null, ready)).toBe('pickedUp');
    expect(primaryAction('completed', true, null, { ...ready, picked_up_at: 'x' })).toBeNull();
    expect(primaryAction('in_progress', true, null, { ...ready, picked_up_at: 'x' })).toBe('complete');
    expect(primaryAction('cancelled', true, null, p)).toBeNull();
  });

  it('a bather and a groomer: Start Bath, Bath Finished, Start Groom, then as every pet', () => {
    const desk: { staff: boolean; employeeId: string | null } = { staff: false, employeeId: null };
    const pet = {
      status: 'waiting' as const, pet_id: 'p', employee_id: 'g', bather_id: 'b', bath_min: 35,
      bath_started_at: null, bath_ended_at: null, groom_started_at: null, ready_at: null, picked_up_at: null,
    };
    const next = (a: Partial<Record<keyof typeof pet, string | number | null>>, who = desk) => {
      const item = { ...pet, ...a } as unknown as Parameters<typeof petOf>[0];
      return primaryAction(item.status, false, null, petOf(item, who));
    };
    const bather = { staff: true, employeeId: 'b' };
    const groomer = { staff: true, employeeId: 'g' };
    const bathing = { status: 'in_progress', bath_started_at: 'x' };
    const bathed = { ...bathing, bath_ended_at: 'x' };
    expect([next({}), next(bathing), next(bathed), next({ ...bathed, groom_started_at: 'x' })]).toEqual(['startBath', 'bathFinished', 'startGroom', 'ready']);
    // Each only their own part; the pet stays in both lists.
    expect([next({}, bather), next(bathing, bather), next(bathed, bather)]).toEqual(['startBath', 'bathFinished', null]);
    expect([next({}, groomer), next(bathing, groomer), next(bathed, groomer)]).toEqual([null, 'bathFinished', 'startGroom']);
    expect(next({ ...bathed, ready_at: 'x' })).toBe('pickedUp');
    // Nobody shares it: the steps are the usual ones.
    expect(next({ bather_id: null, bath_min: null })).toBe('start');
    expect(pairStep({ ...pet, bath_min: null } as never, desk)).toBeNull();
    expect([isWith(pet, 'b'), isWith(pet, 'g'), isWith(pet, 'z'), isWith(pet, null)]).toEqual([true, true, false, false]);
  });

  it('lets a stylist take payment only at their own home visits, and only when allowed', () => {
    const who = { sells: false, staff: true, myEmployeeId: 'e1', staffHomePay: true };
    const home = { employee_id: 'e1', home_visits: {} } as Parameters<typeof takesPayment>[0];
    expect(takesPayment(home, who)).toBe(true);
    expect(takesPayment(home, { ...who, staffHomePay: false })).toBe(false);
    expect(takesPayment({ ...home, employee_id: 'e2' }, who)).toBe(false);
    expect(takesPayment({ ...home, home_visits: null }, who)).toBe(false);
    expect(takesPayment({ ...home, employee_id: 'e2' }, { ...who, sells: true })).toBe(true);
  });
});
