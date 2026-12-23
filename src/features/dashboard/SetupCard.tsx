import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { useServicesChecked } from '@/features/catalog/api';
import { useLocked } from '@/features/plan/locks';
import { PromoBanner } from '@/ui';

import { useGettingStarted } from './api';
import { hideSetup, setupHidden, setupState, withServicesChecked } from './setupSteps';

/**
 * Home's Getting Started card (owner; Help A to Z, Part 5): "x of 11" and the next step. When only newer steps are
 * left (a salon that had finished the old ones), or the 11 are done and one "worth setting up too" step is left, it
 * can be put off with Not Now.
 */
export function SetupCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const { member, business, branch, role } = useWorkspace();
  const locked = useLocked();
  const owner = role === 'owner';
  const steps = useGettingStarted(branch.id, owner);
  const checked = useServicesChecked(business.id, owner && Boolean(steps.data));
  // Decided when Home opens.
  const [hidden, setHidden] = useState(() => setupHidden(member.id, Date.now()));
  if (!owner || !steps.data) return null;
  // Waits for the services check rather than showing a step that is about to change; if it can't be read, the
  // database's step stands.
  if (checked.isPending) return null;
  const state = setupState(
    withServicesChecked(steps.data, checked.isError ? undefined : checked.data),
    locked,
  );
  if (!state || (state.returning && hidden)) return null;
  const next = t(`home.setup.steps.${state.next.key}`);

  return (
    <PromoBanner
      title={t(state.extra ? 'home.setup.laterTitle' : 'home.setup.title')}
      body={
        state.extra
          ? t('home.setup.laterBody', { next })
          : t('home.setup.body', { done: state.done, total: state.total, next })
      }
      actionLabel={t('home.setup.action')}
      progress={state.extra ? undefined : { done: state.done, total: state.total }}
      illustration="promo-setup"
      onAction={() => router.push(state.next.href)}
      secondary={
        state.returning
          ? {
              label: t('home.setup.notNow'),
              onPress: () => {
                hideSetup(member.id, Date.now());
                setHidden(true);
              },
              testID: 'home-setup-not-now',
            }
          : // A new salon often has its customers in another app (Release 5).
            { label: t('home.setup.bring'), onPress: () => router.push('/settings/bring-data'), testID: 'home-setup-bring' }
      }
      testID="home-setup"
    />
  );
}
