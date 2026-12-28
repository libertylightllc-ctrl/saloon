import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Card, CheckRow, SectionHeader, Text } from '@/ui';

import type { PolicyPart } from './policy';

/** The salon's own words, and the tick without which its booking page does not book. */
export function PolicyTick({ part }: { part: PolicyPart }) {
  const { t } = useTranslation();
  if (!part.policy) return null;
  return (
    <View style={styles.section}>
      <SectionHeader title={t('policy.title')} />
      <Card variant="outlined" style={styles.card}>
        <Text testID="booking-policy">{part.policy.words}</Text>
        <CheckRow label={t('policy.agree')} value={part.ticked} onChange={part.setTicked} testID="booking-policy-tick" />
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.md }, card: { gap: spacing.sm } });
