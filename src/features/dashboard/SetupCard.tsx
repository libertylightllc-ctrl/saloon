import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { PromoBanner } from '@/ui';

import type { Dashboard } from './api';
import { hideSetup, setupHidden, setupState } from './setupSteps';

/** Home's Finish Setting Up card (owner); after the first six steps, it can be put off with Not Now. */
export function SetupCard({ setup }: { setup: Dashboard['setup'] }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { member } = useWorkspace();
  // Decided when Home opens.
  const [hidden, setHidden] = useState(() => setupHidden(member.id, Date.now()));
  const state = setupState(setup);
  if (!state || (state.returning && hidden)) return null;

  return (
    <PromoBanner
      title={t('home.setup.title')}
      body={t('home.setup.body', { done: state.done, total: state.total, next: t(`home.setup.steps.${state.next.key}`) })}
      actionLabel={t('home.setup.action')}
      progress={{ done: state.done, total: state.total }}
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
          : undefined
      }
      testID="home-setup"
    />
  );
}
