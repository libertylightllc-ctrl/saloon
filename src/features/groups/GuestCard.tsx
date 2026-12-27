/** One guest of a group: a first name, and below it what they have done and with whom. The team's form and the booking page. */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Card, IconButton, Text, TextField } from '@/ui';

export function GuestCard({ n, name, onName, onRemove, children }: {
  /** Their place in the list, from 1. */
  n: number;
  name: string;
  onName: (name: string) => void;
  /** Left out while there are only two. */
  onRemove?: () => void;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const title = t('groups.guest', { n });
  return (
    <Card variant="outlined" style={styles.card} testID={`guest-${n}`}>
      <View style={styles.head}>
        <Text variant="h4" style={styles.flex}>
          {title}
        </Text>
        {onRemove ? (
          <IconButton icon="x" variant="plain" size={32} accessibilityLabel={t('groups.remove', { name: name.trim() || title })} onPress={onRemove} testID={`guest-remove-${n}`} />
        ) : null}
      </View>
      <TextField label={t('groups.name')} value={name} onChangeText={onName} maxLength={40} testID={`guest-name-${n}`} />
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, alignItems: 'stretch' },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
