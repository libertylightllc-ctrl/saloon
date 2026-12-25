/**
 * A pet is ready (Release 6): its report card, if the salon writes one (Release 6B), then the message for the Pet Parent on
 * WhatsApp from the salon's own phone. Pets of one booking that are ready together each have their own card.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { SendBookingMessage } from '@/features/queue/SendBookingMessage';
import { useReadyPets } from '@/features/reportCard/api';
import { ReportCardForm } from '@/features/reportCard/ReportCardForm';
import { spacing } from '@/theme';
import { BottomSheet, Button, Text } from '@/ui';

export interface Ready {
  id: string;
  name: string;
  branch_id: string;
  group_id: string | null;
}

export function ReadySheet({ ready, onClose }: { ready: Ready | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={ready !== null} onClose={onClose} title={t('pets.steps.ready')} snapPoints={['92%']}>
      {ready ? <Body key={ready.id} ready={ready} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Body({ ready, onClose }: { ready: Ready; onClose: () => void }) {
  const { t } = useTranslation();
  const pets = useReadyPets(ready).data ?? [];
  return (
    <View style={styles.stack} testID="pet-ready">
      <Text color="textSecondary">{t('pets.steps.readyHint', { name: ready.name })}</Text>
      <Text color="textSecondary">{t('pets.card.first')}</Text>
      {pets.map((p) => (
        <ReportCardForm key={p.id} id={p.id} name={p.name} messageId={ready.id} />
      ))}
      <SendBookingMessage appointmentId={ready.id} kind="ready" />
      <Button label={t('common.done')} variant="ghost" onPress={onClose} testID="pet-ready-done" />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
