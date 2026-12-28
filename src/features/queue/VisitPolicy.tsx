import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

import type { Appointment } from './api';

/** The cancellation policy that counts for a booking (Release 7 C-1): when the customer ticked it, and its words on a tap. */
export function VisitPolicy({ item }: { item: Appointment }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const [open, setOpen] = useState(false);
  const policy = item.booking_policies;
  if (!policy) return null;
  return (
    <Card variant="outlined" style={styles.card} testID="visit-policy">
      <Text variant="bodyStrong">{t('policy.title')}</Text>
      <Text variant="small" color="textSecondary" testID="visit-policy-when">
        {item.policy_at ? t('policy.agreedAt', { when: dates.at(new Date(item.policy_at), business.timezone, 'd MMM yyyy · HH:mm') }) : t('policy.notTicked')}
      </Text>
      {open ? <Text testID="visit-policy-words">{policy.words}</Text> : null}
      <View style={styles.row}>
        <Button label={t(open ? 'policy.hide' : 'policy.read')} variant="ghost" size="sm" onPress={() => setOpen(!open)} testID="visit-policy-read" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ card: { gap: spacing.xs }, row: { flexDirection: 'row' } });
