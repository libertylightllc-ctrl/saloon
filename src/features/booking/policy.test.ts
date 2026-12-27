import { act, renderHook } from '@testing-library/react-native';

import { policyFor, usePolicy, type PolicyWords } from './policy';

let mockLanguage = 'en';
jest.mock('react-i18next', () => ({ useTranslation: () => ({ i18n: { language: mockLanguage } }) }));

const en: PolicyWords = { id: '1', language: 'en', words: 'Cancel a day before, please.' };
const ar: PolicyWords = { id: '2', language: 'ar', words: 'نص السياسة بالعربية' };
const fr: PolicyWords = { id: '3', language: 'fr', words: 'Annulez la veille.' };

it('shows the words in the page’s language, else English, else the first', () => {
  expect(policyFor([en, ar], 'ar')).toBe(ar);
  expect(policyFor([fr, en], 'hi')).toBe(en);
  expect(policyFor([fr, ar], 'hi')).toBe(fr);
  expect(policyFor([], 'en')).toBeNull();
  expect(policyFor(undefined, 'en')).toBeNull();
});

it('without a policy nothing is asked and nothing is sent', async () => {
  const { result } = await renderHook(() => usePolicy(undefined));
  expect([result.current.ready, result.current.input]).toEqual([true, {}]);
});

it('the tick is for the words on the screen: changed words, or another language, ask again', async () => {
  const { result, rerender } = await renderHook(({ all }: { all: PolicyWords[] }) => usePolicy(all), { initialProps: { all: [en, ar] } });
  expect([result.current.ready, result.current.input]).toEqual([false, {}]);
  await act(async () => result.current.setTicked(true));
  expect([result.current.ready, result.current.input]).toEqual([true, { policy: '1' }]);
  await rerender({ all: [{ ...en, id: '9', words: 'Cancel two days before, please.' }, ar] });
  expect(result.current.ready).toBe(false);
  await rerender({ all: [en, ar] });
  mockLanguage = 'ar';
  await rerender({ all: [en, ar] });
  expect(result.current.ready).toBe(false);
});
