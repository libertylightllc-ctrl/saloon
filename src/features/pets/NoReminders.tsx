/** No Reminders (Release 6B): a Pet Parent who said no is never on Pets Due. Messages about their own bookings still work. */
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { FormError, SwitchRow } from '@/ui';

import { useNoReminders } from './rebookApi';

export function NoReminders({ customer }: { customer: { id: string; no_reminders: boolean } }) {
  const { t } = useTranslation();
  const { business, branch, role } = useWorkspace();
  const save = useNoReminders(business.id);
  if (branch.mode !== 'pets' || !can(role, 'manageCustomers')) return null;
  return (
    <>
      <SwitchRow
        label={t('pets.rebook.no')}
        hint={t('pets.rebook.noHint')}
        value={save.isPending ? save.variables.on : customer.no_reminders}
        onChange={(on) => save.mutate({ customerId: customer.id, on })}
        testID="no-reminders"
      />
      <FormError error={save.error} />
    </>
  );
}
