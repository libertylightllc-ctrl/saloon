/** A saved form leaves its page also when there is nothing to go back to: opened by its address, or refreshed. */
import { renderHook } from '@testing-library/react-native';

import { useGoBack } from './useGoBack';

const mock = { can: true, back: jest.fn(), replace: jest.fn(), path: '/appointment/new' };
jest.mock('expo-router', () => ({
  useRouter: () => ({ canGoBack: () => mock.can, back: mock.back, replace: mock.replace }),
  usePathname: () => mock.path,
}));

it('goes back when it can', async () => {
  const { result } = await renderHook(() => useGoBack());
  result.current();
  expect(mock.back).toHaveBeenCalled();
  expect(mock.replace).not.toHaveBeenCalled();
});

it.each([['/appointment/new', '/queue'], ['/appointment/group', '/queue'], ['/customers/new', '/customers'], ['/expenses/new', '/expenses']])('%s leads to %s', async (path, to) => {
  mock.can = false;
  mock.path = path;
  const { result } = await renderHook(() => useGoBack());
  result.current();
  expect(mock.replace).toHaveBeenLastCalledWith(to);
});
