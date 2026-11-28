import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button, Card, FormError, Text } from '@/ui';

import { useSupportRate, type SupportThread } from './api';

/**
 * "Did this solve it? 👍 / 👎" once Saloqo support marks the conversation Solved (pending work of 28 Nov, 1.3). The
 * answer is kept and shown to the team; after a 👎 the person is asked what is still wrong, and writing below makes the
 * conversation wait for a person again. Nothing shows while it is not Solved.
 */
export function RateAnswer({ thread }: { thread: SupportThread }) {
  const { t } = useTranslation();
  const rate = useSupportRate();
  if (!thread.id || thread.stage !== 'solved') return null;
  if (thread.rating) {
    return (
      <Card variant="outlined" testID="support-rated">
        <Text color="textSecondary">{t(thread.rating === 'up' ? 'support.rate.thanks' : 'support.rate.sorry')}</Text>
      </Card>
    );
  }
  if (!thread.ask_rating) return null;
  const id = thread.id;
  return (
    <Card variant="outlined" style={styles.card} testID="support-rate">
      <Text variant="bodyStrong">{t('support.rate.question')}</Text>
      <View style={styles.row}>
        <Button
          label={t('support.rate.up')}
          variant="secondary"
          size="md"
          loading={rate.isPending && rate.variables?.rating === 'up'}
          onPress={() => rate.mutate({ thread: id, rating: 'up' })}
          testID="support-rate-up"
        />
        <Button
          label={t('support.rate.down')}
          variant="secondary"
          size="md"
          loading={rate.isPending && rate.variables?.rating === 'down'}
          onPress={() => rate.mutate({ thread: id, rating: 'down' })}
          testID="support-rate-down"
        />
      </View>
      <FormError error={rate.error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
