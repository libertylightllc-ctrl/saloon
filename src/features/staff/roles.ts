/** Jobs (B7). `staff` is the Barber / Stylist / Groomer job, named by the salon's type. */
import type { Mode } from '@/theme';

export const ROLE_TITLES = [
  'staff',
  'bather',
  'therapist',
  'nail_technician',
  'makeup_artist',
  'receptionist',
  'cashier',
  'manager',
  'assistant',
  'accountant',
] as const;
export type RoleTitle = (typeof ROLE_TITLES)[number];

const PEOPLE_ONLY: readonly RoleTitle[] = ['therapist', 'nail_technician', 'makeup_artist'];

/** The jobs offered at a salon of this type; someone's present job always stays in sight. */
export const jobsFor = (mode: Mode, now?: RoleTitle | null): RoleTitle[] =>
  ROLE_TITLES.filter((r) => r === now || (mode === 'pets' ? !PEOPLE_ONLY.includes(r) : r !== 'bather'));

/** As takes_clients() in the database: these jobs are not booked for services. */
const NOT_CLIENT_ROLES: readonly string[] = ['cashier', 'receptionist', 'accountant', 'assistant'];
export const takesClients = (role: string): boolean => !NOT_CLIENT_ROLES.includes(role);
