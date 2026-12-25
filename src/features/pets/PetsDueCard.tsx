/** Home → Pets Due (Release 6B), for the owner, managers and the front desk: how many, and the first few. */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { can } from '@/lib/permissions';
import { Icon, ListRow } from '@/ui';

import { usePetsDue } from './rebookApi';

export function PetsDueCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { business, branch, role } = useWorkspace();
  const all = role === 'owner';
  const due = usePetsDue(business.id, branch.id, all, branch.receipt_language, branch.mode === 'pets' && can(role, 'manageCustomers'));
  const names = (due.data ?? []).flatMap((r) => r.pets.map((p) => p.name));
  if (names.length === 0) return null;
  return (
    <ListRow
      leading={<Icon name="bell" />}
      title={`${t('pets.rebook.title')}: ${names.length}`}
      meta={[names.slice(0, 3).join(', ') + (names.length > 3 ? '…' : '')]}
      chevron
      onPress={() => router.push('/pets-due')}
      testID="home-pets-due"
    />
  );
}
