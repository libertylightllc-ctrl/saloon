import { DEFAULT_RULES, withSaved } from './bookingRulesApi';

it('starts from what the booking page does today', () => {
  expect(DEFAULT_RULES).toEqual({ min_notice_min: 30, days_ahead: 30, approve_first: false, answer_hours: 12, waitlist_on: false, groups_on: false, policy_on: false, policy: {} });
});
it('keeps a saved value that is not one of the choices', () => {
  expect(withSaved([30, 60], 60)).toEqual([30, 60]);
  expect(withSaved([30, 60], 45)).toEqual([30, 45, 60]);
});
