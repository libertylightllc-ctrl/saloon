import { AllowedStack } from '@/features/auth/Allowed';

export default function PayrollLayout() {
  return <AllowedStack cap="viewPayroll" feature="payroll" />;
}
