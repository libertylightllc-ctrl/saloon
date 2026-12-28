import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import { visitName } from '@/features/pets/VisitPet';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField, useToast } from '@/ui';

import { useQueueAction, type Appointment } from './api';
import { mayCloseLater } from './notClosed';

/** Undo a no-show of an earlier day: the owner and managers of that branch, with a reason. The visit is then "Not Closed". */
export function UndoNoShow({ item, onDone, small }: { item: Appointment; onDone?: () => void; small?: boolean }) {
  const { t } = useTranslation();
  const toast = useToast();
  const client = useQueryClient();
  const { branch, business, role } = useWorkspace();
  const action = useQueueAction(branch.id);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  if (!mayCloseLater(role) || item.branch_id !== branch.id) return null;

  if (!asking) {
    return (
      <Button
        label={t('queue.actions.undoNoShow')}
        icon="rotate"
        variant="outline"
        size={small ? 'sm' : undefined}
        onPress={() => setAsking(true)}
        testID={`undo-no-show-${item.id}`}
      />
    );
  }
  return (
    <View style={styles.stack}>
      <Text testID="undo-no-show-hint">{t('notClosed.undoHint')}</Text>
      <TextField label={t('notClosed.reason')} value={reason} onChangeText={setReason} autoFocus testID="undo-no-show-reason" />
      <FormError error={action.error} />
      <Button
        label={t('queue.actions.undoNoShow')}
        loading={action.isPending}
        disabled={reason.trim().length < 3}
        onPress={() =>
          action.mutate(
            { action: 'undoNoShow', id: item.id, reason: reason.trim() },
            {
              onSuccess: () => {
                void client.invalidateQueries({ queryKey: keys.customers(business.id) });
                toast(t('notClosed.undone', { name: visitName(item, t('queue.guest')) }));
                setAsking(false);
                setReason('');
                onDone?.();
              },
            },
          )
        }
        testID="undo-no-show-confirm"
      />
      <Button label={t('common.back')} variant="ghost" onPress={() => { setAsking(false); setReason(''); action.reset(); }} />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.md, alignSelf: 'stretch' } });
