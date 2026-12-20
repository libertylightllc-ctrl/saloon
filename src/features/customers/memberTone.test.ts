import { memberBadge } from './memberTone';

describe('the Member badge (H 30, choice 3)', () => {
  it('says Member in the colour of the state', () => {
    expect(memberBadge({ state: 'active', held_until: null })).toMatchObject({
      tone: 'success',
      label: 'customers.member',
    });
    expect(memberBadge({ state: 'due_soon', held_until: null })).toMatchObject({
      tone: 'warning',
      label: 'customers.member',
    });
    expect(memberBadge({ state: 'grace', held_until: null })).toMatchObject({
      tone: 'orange',
      label: 'customers.member',
    });
    expect(memberBadge({ state: 'paused', held_until: null })).toMatchObject({
      tone: 'error',
      label: 'customers.member',
    });
  });

  it('shows a travel pause in grey with its last day', () => {
    expect(memberBadge({ state: 'held', held_until: '2027-01-10' })).toEqual({
      tone: 'neutral',
      label: 'prepaid.common.pausedUntil',
      date: '2027-01-10',
      stateKey: 'prepaid.common.paused',
    });
  });

  it('names the state for a screen reader, so the colour is not the only sign', () => {
    expect(memberBadge({ state: 'due_soon', held_until: null }).stateKey).toBe('status.due_soon');
    expect(memberBadge({ state: 'grace', held_until: null }).stateKey).toBe(
      'prepaid.common.gracePeriod',
    );
    expect(memberBadge({ state: 'paused', held_until: null }).stateKey).toBe(
      'prepaid.common.paused',
    );
  });
});
