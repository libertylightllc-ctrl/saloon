import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing, useTheme } from '@/theme';
import { Button, Icon, Text } from '@/ui';

/** "New version ready, tap to update": it takes its own row at the top, so it never covers a button of the screen. */
export function UpdateBar({ onUpdate }: { onUpdate: () => void }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [sure, setSure] = useState(false);
  const look = [styles.bar, { backgroundColor: theme.colors.primary50, paddingTop: insets.top + spacing.sm }];

  if (sure) {
    return (
      <View style={look} testID="update-sure">
        <Text variant="small" style={styles.text}>
          {t('app.update.lose')}
        </Text>
        <Button size="sm" variant="ghost" label={t('app.update.later')} onPress={() => setSure(false)} testID="update-later" />
        <Button size="sm" label={t('app.update.now')} onPress={onUpdate} testID="update-now" />
      </View>
    );
  }
  return (
    <Pressable accessibilityRole="button" onPress={() => setSure(true)} style={look} testID="update-bar">
      <Icon name="rotate" size={18} color={theme.colors.primaryText} />
      <Text variant="bodyStrong" style={styles.text}>
        {t('app.update.ready')}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, minHeight: 44 },
  text: { flex: 1 },
});
