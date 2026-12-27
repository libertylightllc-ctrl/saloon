import { choiceFrom, choiceQuery } from './linkChoice';

const page = {
  services: [{ id: '1a2b3c4d-0000-4000-8000-000000000001' }, { id: '5e6f7a8b-0000-4000-8000-000000000002' }],
  staff: [{ id: '9c0d1e2f-0000-4000-8000-000000000003' }],
};

test('the link holds only short codes, and the page reads them back', () => {
  const choice = { services: page.services.map((s) => s.id), staff: page.staff[0]!.id };
  expect(choiceQuery(choice)).toBe('?s=1a2b3c4d,5e6f7a8b&w=9c0d1e2f');
  expect(choiceFrom({ s: '1a2b3c4d,5e6f7a8b', w: '9c0d1e2f' }, page)).toEqual(choice);
});

test('nothing chosen is the plain link', () => {
  expect(choiceQuery({ services: [], staff: null })).toBe('');
  expect(choiceFrom({}, page)).toEqual({ services: [], staff: null });
});

test('what the salon no longer offers, and anything strange, is left out', () => {
  expect(choiceFrom({ s: 'ffffffff,1a2b3c4d,<script>', w: 'ffffffff' }, page)).toEqual({ services: [page.services[0]!.id], staff: null });
  expect(choiceFrom({ s: ['1a2b3c4d'], w: 'x' }, page)).toEqual({ services: [], staff: null });
});
