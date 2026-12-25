/** The sheets a pet's "…" menu opens: starting a part, changing people or the driver, moving all pets of the booking. */
import { useTranslation } from 'react-i18next';

import { DriverSheet } from '@/features/home/DriverSheet';
import type { Appointment } from '@/features/queue/api';
import { ReportCardForm } from '@/features/reportCard/ReportCardForm';
import { BottomSheet } from '@/ui';

import { GroupMoveSheet } from './GroupMoveSheet';
import { PeopleSheet } from './PeopleSheet';
import { StartSheet, type Starting } from './StartSheet';
import { visitName } from './VisitPet';

export type PetSheet = { open: 'start'; starting: Starting } | { open: 'people' | 'driver' | 'moveAll' | 'card'; item: Appointment };

export function PetSheets({ sheet, onClose }: { sheet: PetSheet | null; onClose: () => void }) {
  const { t } = useTranslation();
  const card = sheet?.open === 'card' ? sheet.item : null;
  return (
    <>
      <StartSheet starting={sheet?.open === 'start' ? sheet.starting : null} onClose={onClose} />
      <PeopleSheet item={sheet?.open === 'people' ? sheet.item : null} onClose={onClose} />
      <DriverSheet visit={sheet?.open === 'driver' ? sheet.item : null} onClose={onClose} />
      <GroupMoveSheet item={sheet?.open === 'moveAll' ? sheet.item : null} onClose={onClose} />
      <BottomSheet open={card !== null} onClose={onClose} title={t('pets.card.button')} snapPoints={['92%']}>
        {card ? <ReportCardForm key={card.id} id={card.id} name={card.pets?.name ?? visitName(card, t('queue.guest'))} messageId={card.id} /> : null}
      </BottomSheet>
    </>
  );
}
