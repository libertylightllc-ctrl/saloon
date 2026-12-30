import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { cardHidden } from '@/features/webPush/cardDismiss';
import { clockText } from '@/lib/clock';
import { PromoBanner } from '@/ui';

import { useBranchHours } from './api';

const key = (branchId: string) => `sq_hours_card_${branchId}`;
const read = (branchId: string): number | null => {
  try {
    return Number(globalThis.localStorage?.getItem(key(branchId))) || null;
  } catch {
    return null;
  }
};

/**
 * Home, for the owner of a branch without usual hours (one set up before setup asked for them): the queue, the calendar
 * and the booking page all follow those hours; until they are set the public page never says "Open every day" and offers the times
 * the booking rules use without hours, 09:00 to 23:30. Can be put off for 7 days, since shifts alone also work.
 */
export function HoursMissingCard({ otherwise = null }: { otherwise?: ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const { branch, role } = useWorkspace();
  const query = useBranchHours(branch.id, role === 'owner');
  const hours = query.data;
  const [hidden, setHidden] = useState(() => cardHidden(read(branch.id), Date.now()));
  if (role !== 'owner' || hidden || query.isError || (hours && hours.week.length > 0)) return otherwise;
  if (!hours) return null;
  return (
    <PromoBanner
      title={t('hours.missing.title')}
      body={t('hours.missing.body', { from: clockText('09:00'), to: clockText('23:30') })}
      actionLabel={t('hours.missing.action')}
      onAction={() => router.push('/settings/hours')}
      secondary={{
        label: t('home.setup.notNow'),
        onPress: () => {
          try {
            globalThis.localStorage?.setItem(key(branch.id), String(Date.now()));
          } catch {
            // Hidden until Home opens again.
          }
          setHidden(true);
        },
        testID: 'home-hours-missing-not-now',
      }}
      testID="home-hours-missing"
    />
  );
}
