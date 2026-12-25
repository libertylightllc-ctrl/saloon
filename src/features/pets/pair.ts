/**
 * Who baths and who grooms (Release 6B): the choice on the booking screens, and what the free times say about each pet.
 * The database picks everyone not named, and saves the same people it showed with the time.
 */
import { takesClients } from '@/features/staff/roles';

/** The choice for a pet, or for all pets that follow each other. */
export interface Who {
  /** The groomer; with one person, whoever does it all. Null: anyone. */
  employeeId: string | null;
  /** Null: anyone (a walk-in: chosen when the bath starts). */
  batherId: string | null;
  onePerson: boolean;
}
export const ANYONE: Who = { employeeId: null, batherId: null, onePerson: false };

/** Who a free time would be given to, as pet_booking_times says it: one per pet. */
export interface SlotPerson {
  employee_id: string | null;
  bather_id: string | null;
  bath_min: number | null;
  one_person: boolean;
}

/** What the database is sent for one pet. */
export const whoInput = (who: Who, shared: boolean) => ({
  employee_id: who.employeeId,
  ...(shared && !who.onePerson && who.batherId ? { bather_id: who.batherId } : {}),
  ...(shared && who.onePerson ? { one_person: true } : {}),
});

type Person = { id: string; full_name: string; role_title: string };
const bather = (p: Person) => p.role_title === 'bather';

/** People offered for the bath: bathers first. */
export const bathPeople = <P extends Person>(all: readonly P[]): P[] =>
  all.filter((p) => takesClients(p.role_title)).sort((a, b) => Number(bather(b)) - Number(bather(a)));
/** People offered for the groom: bathers last. */
export const groomPeople = <P extends Person>(all: readonly P[]): P[] => [...all].sort((a, b) => Number(bather(a)) - Number(bather(b)));

/** Someone's name on the staff list; a person who left is not on it. */
export const nameOf = (people: readonly { id: string; full_name: string }[] | undefined, id: string | null | undefined): string | null =>
  (id ? people?.find((p) => p.id === id)?.full_name : null) ?? null;
