import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useMarkServicesChecked, useServicesChecked } from '@/features/catalog/api';
import { can } from '@/lib/permissions';
import { spacing, useTheme } from '@/theme';
import { Button, Card, FormError, Icon, Text } from '@/ui';

/**
 * The starter-services note (Release 3.1 F): a new salon starts with sample services; until it changes, adds or deletes
 * one (or taps Got It), the list says so. Got It marks the services checked, which also ticks "Check Your Services".
 */
export function StarterNote() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { business, role } = useWorkspace();
  const owner = can(role, 'manageServices');
  const checked = useServicesChecked(business.id, owner);
  const mark = useMarkServicesChecked(business.id);
  // The refreshed check hides it once Got It is saved.
  if (!owner || checked.data !== false) return null;

  return (
    <Card variant="tinted" testID="services-starter-note">
      <View style={styles.gap}>
        <View style={styles.row}>
          <View
            style={[
              styles.icon,
              { backgroundColor: theme.colors.surface, borderRadius: theme.radius.pill },
            ]}
          >
            <Icon name="sparkles" size={20} color={theme.colors.primaryText} />
          </View>
          <Text style={styles.flex}>{t('services.starterNote')}</Text>
        </View>
        <FormError error={mark.error} />
        <View style={styles.buttons}>
          <Button
            label={t('common.gotIt')}
            size="sm"
            icon="check"
            loading={mark.isPending}
            onPress={() => mark.mutate()}
            testID="services-starter-got-it"
          />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
