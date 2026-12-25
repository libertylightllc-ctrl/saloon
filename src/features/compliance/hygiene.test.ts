import { hygieneDone, hygieneItems } from './api';

it('a pet salon also cleans tubs, dryers and crates', () => {
  expect(hygieneItems('pets').filter((i) => !hygieneItems('gents').includes(i))).toEqual(['tubs_cleaned', 'dryers_cleaned', 'crates_cleaned']);
  expect(hygieneItems('ladies')).toEqual(hygieneItems('gents'));
});

it('a signed day is counted by the list it was signed with', () => {
  expect(hygieneDone({ checklist: { floors_mopped: true, tools_sterilised: false } })).toEqual({ n: 1, total: 2 });
});
