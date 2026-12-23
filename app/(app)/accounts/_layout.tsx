import { AllowedStack } from '@/features/auth/Allowed';

export default function AccountsLayout() {
  return <AllowedStack cap="viewAccounting" feature="accounting" />;
}
