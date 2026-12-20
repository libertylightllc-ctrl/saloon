/**
 * Cancel and Save fixed at the bottom of a settings form (Release 3.1, parts C and D), for Screen's `footer`. While
 * Save is off, one line says why (the first thing missing); a save that failed says so here too, by the button.
 * testIDs: `<prefix>-save`, `<prefix>-cancel`, `<prefix>-why`.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { Button, FormError, Text } from '@/ui';

export function SaveBar({
  why,
  error,
  disabled,
  loading,
  onSave,
  onCancel,
  testID,
}: {
  /** Why Save is off, when it is for something missing. */
  why?: string | null;
  error?: unknown;
  disabled: boolean;
  loading: boolean;
  onSave: () => void;
  onCancel?: () => void;
  testID: string;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.bar}>
      {why && disabled ? (
        <Text variant="small" color="textSecondary" align="center" testID={`${testID}-why`}>
          {why}
        </Text>
      ) : null}
      <FormError error={error} />
      <View style={styles.buttons}>
        {onCancel ? (
          <View style={styles.flex}>
            <Button
              label={t('common.cancel')}
              variant="outline"
              onPress={onCancel}
              testID={`${testID}-cancel`}
            />
          </View>
        ) : null}
        <View style={styles.flex}>
          <Button
            label={t('common.save')}
            disabled={disabled}
            loading={loading}
            onPress={onSave}
            testID={`${testID}-save`}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { gap: spacing.sm },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
