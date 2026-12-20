import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { semantic, spacing, useTheme } from '@/theme';
import { Button, ListRow, Text } from '@/ui';

import { customerNo, customerNoInText } from './number';
import type { PhoneOwner } from './phoneCheck';

/**
 * "This phone number belongs to Fatima Ali (C-0042)." (H 28), with what to do: Open Profile (the customer form), or
 * pick that customer (a search in checkout or a booking), or Save Anyway when they share a family phone.
 */
export function PhoneTaken({
  owners,
  onOpen,
  onPick,
  onSaveAnyway,
  saving,
}: {
  owners: readonly PhoneOwner[];
  /** The customer form: go to that customer. */
  onOpen?: (owner: PhoneOwner) => void;
  /** A customer search: use that customer instead of adding a new one. */
  onPick?: (owner: PhoneOwner) => void;
  onSaveAnyway: () => void;
  saving?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const rtl = i18n.dir() === 'rtl';
  const theme = useTheme();
  if (!owners.length) return null;
  return (
    <View
      style={[
        styles.box,
        {
          backgroundColor: semantic.warning.surface,
          borderColor: semantic.warning.border,
          borderRadius: theme.radius.md,
        },
      ]}
      accessibilityRole="alert"
      testID="phone-taken"
    >
      {owners.slice(0, 3).map((o) => (
        <View key={o.id} style={styles.owner}>
          <Text weight="medium" testID={`phone-taken-${o.number}`}>
            {t('customers.phoneTaken', { name: o.name, number: customerNoInText(o.number, rtl) })}
          </Text>
          {onOpen ? (
            <View style={styles.row}>
              <Button
                label={t('customers.openProfile')}
                icon="user"
                size="sm"
                variant="secondary"
                onPress={() => onOpen(o)}
                testID={`phone-taken-open-${o.number}`}
              />
            </View>
          ) : null}
          {onPick ? (
            <ListRow
              title={o.name}
              meta={[customerNo(o.number)]}
              chevron
              onPress={() => onPick(o)}
              testID={`phone-taken-pick-${o.number}`}
            />
          ) : null}
        </View>
      ))}
      <Text variant="small" color="textOnTint">
        {t('customers.phoneTakenHint')}
      </Text>
      <View style={styles.row}>
        <Button
          label={t('customers.saveAnyway')}
          size="sm"
          variant="outline"
          loading={saving}
          onPress={onSaveAnyway}
          testID="phone-taken-save-anyway"
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, padding: spacing.md, borderWidth: 1 },
  owner: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
