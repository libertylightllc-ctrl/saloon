/**
 * Home → "Special Hours Coming Up": from 7 days before they start, with the way to tell customers, and for the owner
 * and managers a link to change Google's hours by hand (Saloqo does not change them).
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { shiftBusinessDate } from '@/lib/dates';
import { can } from '@/lib/permissions';
import { spacing } from '@/theme';
import { Button, Card, SectionHeader, Text } from '@/ui';

import { useBranchHours, type SpecialHours } from './api';
import { useHoursWords } from './labels';
import { ShareHoursSheet } from './ShareHoursSheet';

const GOOGLE_PROFILE = 'https://business.google.com/';

export function HoursAheadCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const words = useHoursWords();
  const { branch, role } = useWorkspace();
  const hours = useBranchHours(branch.id);
  const [share, setShare] = useState<SpecialHours | null>(null);
  const manages = can(role, 'manageHours');
  const today = hours.data?.today;
  const soon = today ? hours.data!.special.filter((s) => s.from > today && s.from <= shiftBusinessDate(today, 7)) : [];
  if (soon.length === 0) return null;
  return (
    <View style={styles.block} testID="home-hours">
      <SectionHeader title={t('hours.home.title')} actionLabel={t('hours.home.open')} onAction={() => router.push('/hours')} />
      <Card style={styles.card}>
        {soon.map((s) => (
          <View key={s.id} style={styles.item}>
            <Text weight="semibold">{words.name(s)}</Text>
            <Text color="textSecondary">{words.days(s.from, s.to)}</Text>
            <Text color="textSecondary">{s.kind === 'closed' ? t('hours.closed') : words.hours(s.hours ?? [])}</Text>
            {s.estimated ? (
              <Text variant="small" color="textSecondary">
                {t('hours.estimatedHint')}
              </Text>
            ) : null}
            {manages ? <Button label={t('hours.share.title')} icon="share" variant="secondary" size="sm" onPress={() => setShare(s)} testID={`home-hours-share-${s.group_id}`} /> : null}
          </View>
        ))}
        {manages ? (
          <>
            <Text variant="small" color="textSecondary">
              {t('hours.home.googleHint')}
            </Text>
            <Button label={t('hours.home.google')} variant="outline" size="sm" onPress={() => void Linking.openURL(GOOGLE_PROFILE)} testID="home-hours-google" />
          </>
        ) : null}
      </Card>
      <ShareHoursSheet special={share} onClose={() => setShare(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  card: { gap: spacing.md },
  item: { gap: spacing.xs, alignItems: 'flex-start' },
});
