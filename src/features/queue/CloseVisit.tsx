import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { visitName } from '@/features/pets/VisitPet';
import { formatMoney } from '@/lib/money';
import { semantic, spacing, useTheme } from '@/theme';
import { BottomSheet, Button, Card, FormError, Text, TextField, useToast } from '@/ui';

import { useQueueAction, type Appointment } from './api';
import type { CloseWay } from './notClosed';
import { useCloseWays } from './useNotClosed';
import { useTakesPayment } from './useTakesPayment';
import { asksWhoCancels, WhoCancels, type CancelledBy } from './WhoCancels';

export type OnClose = (item: Appointment, way: CloseWay) => void;

/** What `Left` keeps as the reason in the history. */
const LEFT = 'Left';

/** Closing an old visit: the bill opens Quick Sale; the others ask first, on one sheet. */
export function useCloseVisit() {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch, business } = useWorkspace();
  const client = useQueryClient();
  const pay = useTakesPayment();
  const action = useQueueAction(branch.id);
  const [asked, setAsked] = useState<{ item: Appointment; way: Exclude<CloseWay, 'bill'> } | null>(null);
  const [reason, setReason] = useState('');
  const [by, setBy] = useState<CancelledBy | null>(null);
  const { mode } = useTheme();
  const ways = useCloseWays();

  const close = () => {
    setAsked(null);
    setReason('');
    setBy(null);
    action.reset();
  };
  const onClose: OnClose = (item, way) => (way === 'bill' ? pay.open(item.id) : setAsked({ item, way }));

  const item = asked?.item ?? null;
  const way = asked?.way ?? null;
  const name = item ? visitName(item, t('queue.guest')) : '';
  const cancels = way === 'cancel' || way === 'cancelStarted';
  const asksReason = cancels || way === 'noBill';
  const asksWho = way === 'cancel' && asksWhoCancels(item);
  const cutoff = Number((branch.settings as Record<string, unknown>).cancel_cutoff_hours ?? 12);

  const run = () => {
    if (!item || !way) return;
    action.mutate(
      { action: way === 'left' ? 'cancel' : way, id: item.id, reason: way === 'left' ? LEFT : reason.trim(), by: way === 'left' ? 'customer' : (by ?? undefined) },
      {
        onSuccess: (result) => {
          void client.invalidateQueries({ queryKey: keys.customers(business.id) });
          const outcome = way === 'cancel' && (result === 'refund' || result === 'forfeit') ? result : null;
          toast(way === 'left' || way === 'noBill' ? t(`notClosed.${way}Done`, { name }) : outcome ? t(`queue.toast.cancel_${outcome}`, { name }) : t(`queue.toast.${way}`, { name }));
          close();
        },
      },
    );
  };

  const sheet = (
    <BottomSheet
      open={asked !== null}
      onClose={close}
      title={way === 'noShow' ? t('notClosed.noShowTitle', { name }) : way === 'left' ? t('notClosed.leftTitle', { name }) : way === 'noBill' ? t('notClosed.noBillTitle', { name }) : name}
    >
      <View style={styles.stack}>
        {way === 'noShow' && (item?.customer_id || item?.group_id) ? <Text testID="close-hint">{t('notClosed.noShowHint')}</Text> : null}
        {way === 'left' ? <Text testID="close-hint">{t('notClosed.leftHint')}</Text> : null}
        {way === 'noBill' ? <Text testID="close-hint">{t('notClosed.noBillHint')}</Text> : null}
        {way === 'noBill' && item ? (
          // A visit that was paid needs its bill (owner, 28 Dec 2026): the way to it is in the same window.
          <Card variant="outlined" style={[styles.paid, { backgroundColor: semantic.warning.surface, borderColor: semantic.warning.border }]} testID="close-paid">
            <Text variant="bodyStrong">{t('notClosed.paidHint')}</Text>
            {ways(item).includes('bill') ? (
              <Button
                label={t('notClosed.bill')}
                size="md"
                onPress={() => {
                  close();
                  pay.open(item.id);
                }}
                testID="close-make-bill"
              />
            ) : null}
          </Card>
        ) : null}
        {item?.deposit_status === 'held' ? (
          <Text color="textSecondary">{t('queue.depositRule', { amount: formatMoney(item.deposit_minor), hours: cutoff })}</Text>
        ) : null}
        {asksWho && item ? <WhoCancels item={item} value={by} onChange={setBy} /> : null}
        {asksReason ? <TextField label={t(cancels ? 'queue.cancelReason' : 'notClosed.reason')} value={reason} onChangeText={setReason} placeholder={way === 'noBill' ? t('notClosed.reasonExample', { context: mode }) : undefined} autoFocus={cancels && !asksWho} testID="close-reason" /> : null}
        <FormError error={action.error} />
        <Button
          label={t(way === 'noShow' ? 'queue.actions.noShow' : way === 'left' || way === 'noBill' ? `notClosed.${way}` : way === 'cancelStarted' ? 'queue.actions.cancelVisit' : 'queue.confirmCancel')}
          variant={way === 'left' || way === 'noBill' ? 'primary' : 'danger'}
          loading={action.isPending}
          disabled={(asksReason && reason.trim().length < 3) || (asksWho && !by)}
          onPress={run}
          testID="close-confirm"
        />
        <Button label={t('common.back')} variant="ghost" onPress={close} />
      </View>
    </BottomSheet>
  );
  return { onClose, sheet };
}

/** Make The Bill, Completed No Bill, No-show, Cancel or Left: only the ones this login has. */
export function CloseButtons({ item, onClose }: { item: Appointment; onClose: OnClose }) {
  const { t } = useTranslation();
  const ways = useCloseWays()(item);
  const label = (way: CloseWay) =>
    way === 'bill' || way === 'left' || way === 'noBill' ? t(`notClosed.${way}`) : way === 'cancelStarted' ? t('queue.actions.cancelVisit') : t(`queue.actions.${way}`);
  if (ways.length === 0) return null;
  return (
    <View style={styles.buttons}>
      {ways.map((way) => (
        <Button key={way} label={label(way)} size="sm" variant={way === 'bill' ? 'row' : 'outline'} onPress={() => onClose(item, way)} testID={`close-${way}-${item.id}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  paid: { gap: spacing.md, alignItems: 'stretch' },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
