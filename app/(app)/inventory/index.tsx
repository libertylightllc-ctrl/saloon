import { InventoryScreen } from '@/features/inventory/InventoryScreen';
import { ProductListScreen } from '@/features/inventory/ProductListScreen';
import { useLocked } from '@/features/plan/locks';

/** Starter has a simple product list where the other plans have Inventory. */
export default function InventoryRoute() {
  return useLocked()('stock') ? <ProductListScreen /> : <InventoryScreen />;
}
