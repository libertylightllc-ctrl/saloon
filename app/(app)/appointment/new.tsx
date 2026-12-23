import { useWorkspace } from '@/features/auth/session';
import { NewPetVisitScreen } from '@/features/pets/NewPetVisitScreen';
import { NewAppointmentScreen } from '@/features/queue/NewAppointmentScreen';

/** A pet grooming salon books pets; every other salon keeps its own form. */
export default function NewVisitRoute() {
  const { branch } = useWorkspace();
  return branch.mode === 'pets' ? <NewPetVisitScreen /> : <NewAppointmentScreen />;
}
