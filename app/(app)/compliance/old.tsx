import { Allowed } from '@/features/auth/Allowed';
import { OldPapersScreen } from '@/features/compliance/OldPapers';

export default function OldPapersRoute() {
  return (
    <Allowed cap="manageCompliance">
      <OldPapersScreen />
    </Allowed>
  );
}
