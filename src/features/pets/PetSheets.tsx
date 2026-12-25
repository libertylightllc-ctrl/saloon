/** The sheets a pet's "…" menu opens: starting a part, changing people or the driver, moving all pets of the booking. */
import { DriverSheet } from '@/features/home/DriverSheet';
import type { Appointment } from '@/features/queue/api';

import { GroupMoveSheet } from './GroupMoveSheet';
import { PeopleSheet } from './PeopleSheet';
import { StartSheet, type Starting } from './StartSheet';

export type PetSheet = { open: 'start'; starting: Starting } | { open: 'people' | 'driver' | 'moveAll'; item: Appointment };

export function PetSheets({ sheet, onClose }: { sheet: PetSheet | null; onClose: () => void }) {
  return (
    <>
      <StartSheet starting={sheet?.open === 'start' ? sheet.starting : null} onClose={onClose} />
      <PeopleSheet item={sheet?.open === 'people' ? sheet.item : null} onClose={onClose} />
      <DriverSheet visit={sheet?.open === 'driver' ? sheet.item : null} onClose={onClose} />
      <GroupMoveSheet item={sheet?.open === 'moveAll' ? sheet.item : null} onClose={onClose} />
    </>
  );
}
