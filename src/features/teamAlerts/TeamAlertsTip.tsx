import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing, useTheme } from '@/theme';
import { Button, Card, Icon, Text } from '@/ui';

import { useSaveTeamAlerts, useTeamAlerts } from './api';

/** Home, once for each owner: "New: Alerts About Your Team". Kept with the account, so it is gone on every device. */
export function TeamAlertsTip({ otherwise = null }: { otherwise?: ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const { role } = useWorkspace();
  const { data, isPending } = useTeamAlerts(role === 'owner');
  const save = useSaveTeamAlerts();
  // Home shows one card at a time: the others come after this one, once it is known whether it is needed.
  if (role === 'owner' && isPending) return null;
  if (!data?.tell) return otherwise;

  return (
    <Card variant="tinted" testID="home-team-alerts">
      <View style={styles.gap}>
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.pill }]}>
            <Icon name="bell" size={20} color={theme.colors.primaryText} />
          </View>
          <View style={styles.flex}>
            <Text variant="h4">{t('teamAlerts.newTitle')}</Text>
            <Text color="textSecondary">
              {data.attendance ? t('teamAlerts.newBody', { minutes: Math.max(data.after_min, data.late_min) }) : t('teamAlerts.newBodyDevice')}
            </Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button
            label={t('teamAlerts.see')}
            size="sm"
            onPress={() => {
              save.mutate({ told: true });
              router.push('/notification-settings');
            }}
            testID="home-team-alerts-see"
          />
          <Button label={t('teamAlerts.gotIt')} size="sm" variant="ghost" onPress={() => save.mutate({ told: true })} testID="home-team-alerts-got-it" />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: spacing.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
