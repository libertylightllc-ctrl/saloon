/** Starter's product list (owner, 22 Dec 2026): products to sell first, supplies and tools from before below, to read. */
import { screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { StockItem } from './api';
import { ProductListScreen } from './ProductListScreen';

let mockRows: Partial<StockItem>[] = [];
jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), useRouter: () => ({ push: jest.fn() }), usePathname: () => '/inventory' }));
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => ({ business: { id: 'b' }, branch: { id: 'br' }, role: 'owner' }) }));
jest.mock('@/features/plan/PlanLock', () => ({ LockCard: () => null }));
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
jest.mock('./api', () => ({
  useInventory: () => ({ isPending: false, isError: false, error: null, isRefetching: false, refetch: jest.fn(), data: mockRows }),
}));

const item = (name: string, kind: StockItem['kind'], active = true): Partial<StockItem> => ({
  item_id: name, name, kind, active, sell_price_minor: kind === 'retail' ? 4500 : null,
});
const order = () => screen.getAllByTestId(/^(item-|products-older)/).map((n) => n.props.testID as string);

warmUpRendering();

it('lists products to sell first, then the older items under their own heading', async () => {
  mockRows = [item('Blades', 'consumable'), item('Old Wax', 'retail', false), item('Clipper', 'tool'), item('Shampoo', 'retail')];
  await renderInApp(<ProductListScreen />);
  expect(order()).toEqual(['item-Shampoo', 'item-Old Wax', 'products-older', 'item-Blades', 'item-Clipper']);
});

it('has no older heading without older items, and says how to start when there is nothing to sell', async () => {
  mockRows = [item('Shampoo', 'retail')];
  const view = await renderInApp(<ProductListScreen />);
  expect(screen.queryByTestId('products-older')).toBeNull();
  await view.unmount();
  mockRows = [item('Blades', 'consumable')];
  await renderInApp(<ProductListScreen />);
  expect(screen.getByText('No products yet. Add a name and a price to sell one in Quick Sale.')).toBeTruthy();
  expect(order()).toEqual(['products-older', 'item-Blades']);
});
