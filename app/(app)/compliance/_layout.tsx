import { AllowedStack } from '@/features/auth/Allowed';

export default function ComplianceLayout() {
  return <AllowedStack cap={['viewCompliance', 'signHygiene']} feature="licences" />;
}
