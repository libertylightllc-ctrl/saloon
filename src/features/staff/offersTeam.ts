import { can, type Role } from '@/lib/permissions';

/** Only once the list has arrived and is empty: never while it loads, or for a moment on a slow phone. */
export const offersTeam = (role: Role, people: readonly unknown[] | undefined) => people?.length === 0 && can(role, 'manageStaff');
