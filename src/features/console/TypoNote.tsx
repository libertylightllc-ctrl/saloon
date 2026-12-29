import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { meantEmail } from '@/features/auth/emailTypo';
import { semantic, spacing } from '@/theme';
import { Icon, Text } from '@/ui';

/** "This address looks mistyped. It may be mona@gmail.com." Beside a salon owner's address and before Send; it only says so. */
export function TypoNote({ email }: { email: string | null }) {
  const { t } = useTranslation();
  const meant = email ? meantEmail(email) : null;
  if (!meant) return null;
  return (
    <View style={styles.row} testID="console-email-typo">
      <Icon name="alert" size={18} color={semantic.warning.main} />
      <Text variant="small" style={styles.text}>
        {t('console.mail.typo', { email: meant })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1 },
});
