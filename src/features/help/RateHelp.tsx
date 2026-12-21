/**
 * "Did this help? Yes / No" under a help article or an assistant's answer (Help A to Z, Part 4), for signed-in salon
 * members. After a tap: a short thanks; tapping the other answer changes it. After "No" on an article: Ask The Team.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useSession } from '@/features/auth/session';
import { spacing } from '@/theme';
import { Button, Card, FormError, Text } from '@/ui';

import { useHelpRate } from './api';
import { readerLanguage } from './useHelp';

export function RateHelp({
  article,
  message,
  askTeam,
  testID = 'help-rate',
}: {
  /** The article's id (small letters and -). */
  article: string;
  /** The chat answer being rated. */
  message?: string;
  /** After "No", show Ask The Team (on the article screen; the chat is already the team). */
  askTeam?: boolean;
  testID?: string;
}) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { business, member } = useSession();
  const rate = useHelpRate();
  const [helped, setHelped] = useState<boolean | null>(null);
  if (!business || !member) return null;
  const answer = (yes: boolean) =>
    rate.mutate(
      { article, helped: yes, language: readerLanguage(i18n.language), message },
      { onSuccess: () => setHelped(yes) },
    );
  const pending = (yes: boolean) => rate.isPending && rate.variables?.helped === yes;
  return (
    <Card variant="outlined" style={styles.card} testID={testID}>
      <Text variant="bodyStrong">{t('help.didHelp')}</Text>
      <View style={styles.row}>
        <Button
          label={t('help.yes')}
          icon="thumbsUp"
          variant={helped === true ? 'primary' : 'secondary'}
          size="md"
          loading={pending(true)}
          onPress={() => answer(true)}
          testID={`${testID}-yes`}
        />
        <Button
          label={t('help.no')}
          icon="thumbsDown"
          variant={helped === false ? 'primary' : 'secondary'}
          size="md"
          loading={pending(false)}
          onPress={() => answer(false)}
          testID={`${testID}-no`}
        />
      </View>
      {helped !== null ? (
        <Text variant="small" color="textSecondary" testID={`${testID}-thanks`}>
          {t('help.thanks')}
        </Text>
      ) : null}
      {helped === false && askTeam ? (
        <Button
          label={t('help.askTeam')}
          icon="messageCircle"
          variant="secondary"
          onPress={() => router.push('/support')}
          testID={`${testID}-ask-team`}
        />
      ) : null}
      <FormError error={rate.error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
