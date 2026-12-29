/**
 * The booking of an alert, on top of the queue (Alerts, 29 Dec 2026): a tap on an alert, in the bell or on the phone, opens
 * /queue?visit=<id>. Whatever day it is on, it shows here with its buttons. A login that may not see it (any more) gets only
 * a sentence: the database gives the booking to nobody else.
 */
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useBranches, useSwitchBranch } from '@/features/branches/api';
import { keys } from '@/features/live/useLiveSync';
import { supabase } from '@/lib/supabase';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, IconButton, SectionHeader, Text } from '@/ui';

import { APPOINTMENT_SELECT, type Appointment } from './api';
import { QueueRow } from './QueueRow';
import type { useQueueHandlers } from './useQueueHandlers';

function useAlertVisit(branchId: string, id: string) {
  return useQuery({
    queryKey: [...keys.appointments(branchId), 'alert', id],
    queryFn: async (): Promise<Appointment | null> => {
      const { data, error } = await supabase.from('appointments').select(APPOINTMENT_SELECT).eq('id', id).maybeSingle();
      if (error) throw error;
      return data as unknown as Appointment | null;
    },
  });
}

export function AlertVisit({ id, now, handlers }: { id: string; now: Date; handlers: ReturnType<typeof useQueueHandlers> }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { branch, business } = useWorkspace();
  const visit = useAlertVisit(branch.id, id);
  if (visit.isPending) return null;
  const item = visit.data ?? null;
  const close = () => router.setParams({ visit: undefined });
  return (
    <View style={styles.list} testID="alert-visit">
      <View style={styles.head}>
        <View style={styles.flex}>
          <SectionHeader title={t('notifications.fromAlert')} />
        </View>
        <IconButton icon="x" variant="plain" size={36} accessibilityLabel={t('common.close')} onPress={close} testID="alert-visit-close" />
      </View>
      {!item ? (
        <Card variant="outlined" testID="alert-visit-none">
          <Text>{t('notifications.cannotOpen')}</Text>
        </Card>
      ) : (
        <>
          <Text weight="semibold">{dates.at(item.scheduled_at, business.timezone, 'EEE d MMM · HH:mm')}</Text>
          {item.branch_id === branch.id ? (
            <QueueRow
              item={item}
              now={now}
              timeZone={business.timezone}
              busy={handlers.isBusy(item.id)}
              onAction={handlers.onAction}
              canSell={handlers.canPay(item)}
              onMore={handlers.openMenu}
            />
          ) : (
            <OtherBranch item={item} now={now} />
          )}
        </>
      )}
    </View>
  );
}

/** A booking of another branch: shown, with a button that opens that branch first. */
function OtherBranch({ item, now }: { item: Appointment; now: Date }) {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const name = useBranches(business.id).data?.find((b) => b.id === item.branch_id)?.name ?? '';
  const open = useSwitchBranch();
  return (
    <>
      <QueueRow item={item} now={now} timeZone={business.timezone} />
      <Button label={t('notifications.openBranch', { branch: name })} variant="outline" loading={open.isPending} onPress={() => open.mutate(item.branch_id)} testID="alert-visit-branch" />
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
});
