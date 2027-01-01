import { asksWhoCancels, isLateCancel } from './WhoCancels';

jest.mock('@/features/auth/session', () => ({ useWorkspace: () => ({}) }));
jest.mock('@/ui', () => ({}));

describe('who cancels', () => {
  const visit = { scheduled_at: '2027-01-10T10:00:00Z' };
  it('asks only when money was paid in advance, or for a group', () => {
    expect(asksWhoCancels({ deposit_status: 'held', group_id: null })).toBe(true);
    expect(asksWhoCancels({ deposit_status: 'none', group_id: 'g' })).toBe(true);
    expect(asksWhoCancels({ deposit_status: 'none', group_id: null })).toBe(false);
    expect(asksWhoCancels({ deposit_status: 'refunded', group_id: null })).toBe(false);
    expect(asksWhoCancels(null)).toBe(false);
  });
  it('is late at the salon’s hours, as the database counts', () => {
    expect(isLateCancel(visit, 24, new Date('2027-01-09T09:59:59Z'))).toBe(false);
    expect(isLateCancel(visit, 24, new Date('2027-01-09T10:00:00Z'))).toBe(true);
    expect(isLateCancel(visit, 0, new Date('2027-01-10T09:00:00Z'))).toBe(false);
  });
});
