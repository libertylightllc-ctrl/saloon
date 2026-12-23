/** A pet is ready (Release 6): tell the Pet Parent on WhatsApp from the salon's own phone. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SendBookingMessage } from '@/features/queue/SendBookingMessage';
import { spacing } from '@/theme';
import { BottomSheet, Button, Text } from '@/ui';

export function ReadySheet({ ready, onClose }: { ready: { id: string; name: string } | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={ready !== null} onClose={onClose} title={t('pets.steps.ready')}>
      {ready ? (
        <View style={styles.stack} testID="pet-ready">
          <Text color="textSecondary">{t('pets.steps.readyHint', { name: ready.name })}</Text>
          <SendBookingMessage appointmentId={ready.id} kind="ready" />
          <Button label={t('common.done')} variant="ghost" onPress={onClose} testID="pet-ready-done" />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
