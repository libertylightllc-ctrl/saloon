import { AllowedStack } from '@/features/auth/Allowed';

export default function PurchasesLayout() {
  return <AllowedStack cap="viewPurchases" feature="stock" />;
}
