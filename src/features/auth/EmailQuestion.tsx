import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

/** "Did you mean mona@gmail.com?" It never blocks anyone: the address can stay as typed. */
export function EmailQuestion({ meant, onYes, onNo }: { meant: string; onYes: () => void; onNo: () => void }) {
  const { t } = useTranslation();
  return (
    <Card variant="outlined" style={styles.card} testID="email-question">
      <Text variant="bodyStrong" accessibilityLiveRegion="polite">
        {t('auth.emailCheck.title')}
      </Text>
      <Text>{t('auth.emailCheck.body', { email: meant })}</Text>
      <View style={styles.row}>
        <Button label={t('auth.emailCheck.yes')} size="md" onPress={onYes} testID="email-question-yes" />
        <Button label={t('auth.emailCheck.no')} size="md" variant="ghost" onPress={onNo} testID="email-question-no" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
