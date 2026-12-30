/**
 * Where people are picked and the branch has nobody yet, as in every new salon: the owner gets one short way to Staff.
 * Nobody else may add people, so nobody else sees it. Picking a person is never needed to go on.
 */
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { Button } from '@/ui';

import { offersTeam } from './offersTeam';

export function AddTeam({ people, onLeave }: {
  /** The branch's people; undefined while they load. */
  people: readonly unknown[] | undefined;
  /** Closes the sheet it stands in. */
  onLeave?: () => void;
}) {
  const { t } = useTranslation();
  const { role } = useWorkspace();
  if (!offersTeam(role, people)) return null;
  return (
    <Button
      label={t('team.addFirst')}
      icon="userPlus"
      size="sm"
      variant="outline"
      onPress={() => {
        onLeave?.();
        router.push('/staff');
      }}
      testID="add-team"
    />
  );
}
