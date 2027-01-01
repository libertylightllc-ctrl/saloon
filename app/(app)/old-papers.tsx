import { Allowed } from '@/features/auth/Allowed';
import { OldPapersScreen } from '@/features/compliance/OldPapers';

/** Outside the Compliance pages: a salon whose plan has no Compliance still gets its old copies. */
export default function OldPapersRoute() {
  return (
    <Allowed cap="manageCompliance">
      <OldPapersScreen />
    </Allowed>
  );
}
