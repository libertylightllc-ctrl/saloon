import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import type { useWebPush } from '@/features/webPush/useWebPush';
import { errorCode } from '@/lib/errors';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, Card, Chip, Icon, SwitchRow, Text, useToast } from '@/ui';

import { AFTER_MINUTES, useSaveTeamAlerts, useTeamAlerts, type TeamAlertsChange } from './api';

/** More → Notifications → "Your Team": the switches of this owner or manager. Nobody else sees the card. */
export function TeamAlertsCard({ push, onTurnOn }: { push: ReturnType<typeof useWebPush>; onTurnOn: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { role } = useWorkspace();
  const { data } = useTeamAlerts();
  const save = useSaveTeamAlerts();
  if (!data) return null;
  const set = (change: TeamAlertsChange) => save.mutate(change, { onError: (e) => toast(t(`errors.${errorCode(e)}`), 'error') });
  const wait = Math.max(data.after_min, data.late_min);

  return (
    <Card testID="team-alerts">
      <View style={styles.gap}>
        <View style={styles.texts}>
          <Text variant="h4">{t('teamAlerts.title')}</Text>
          <Text variant="small" color="textSecondary">
            {t('teamAlerts.intro')}
          </Text>
        </View>
        <DeviceLine push={push} onTurnOn={onTurnOn} />
        {data.attendance ? (
          <>
            <SwitchRow label={t('teamAlerts.notIn')} hint={t('teamAlerts.notInHint')} value={data.not_in} onChange={(not_in) => set({ not_in })} testID="team-alerts-not-in" />
            {data.not_in ? (
              <View style={styles.texts}>
                {role === 'owner' ? (
                  <>
                    <Text variant="small" weight="semibold">
                      {t('teamAlerts.after')}
                    </Text>
                    <View style={styles.chips}>
                      {AFTER_MINUTES.map((m) => (
                        <Chip key={m} label={t('teamAlerts.minutes', { count: m })} selected={data.after_min === m} onPress={() => set({ after_min: m })} testID={`team-alerts-after-${m}`} />
                      ))}
                    </View>
                  </>
                ) : (
                  <Text variant="small" color="textSecondary" testID="team-alerts-after">
                    {t('teamAlerts.ownerSets', { minutes: data.after_min })}
                  </Text>
                )}
                {wait > data.after_min ? (
                  <Text variant="small" color="textSecondary" testID="team-alerts-late">
                    {t('teamAlerts.waitsLate', { late: wait })}
                  </Text>
                ) : null}
                {data.clock_in_used ? null : (
                  <Text variant="small" color="textSecondary" testID="team-alerts-not-used">
                    {t('teamAlerts.notUsed')}
                  </Text>
                )}
              </View>
            ) : null}
            <SwitchRow label={t('teamAlerts.clockedIn')} hint={t('teamAlerts.clockedInHint')} value={data.clocked_in} onChange={(clocked_in) => set({ clocked_in })} testID="team-alerts-clocked-in" />
            <SwitchRow label={t('teamAlerts.clockedOut')} hint={t('teamAlerts.clockedOutHint')} value={data.clocked_out} onChange={(clocked_out) => set({ clocked_out })} testID="team-alerts-clocked-out" />
          </>
        ) : null}
        <SwitchRow label={t('teamAlerts.newDevice')} hint={t('teamAlerts.newDeviceHint')} value={data.new_device} onChange={(new_device) => set({ new_device })} testID="team-alerts-new-device" />
        {data.attendance ? null : (
          <Text variant="small" color="textSecondary" testID="team-alerts-plan">
            {t('teamAlerts.needsPlan')}
          </Text>
        )}
      </View>
    </Card>
  );
}

/** A switch that is on and a device that stays silent would mislead: said here, with the way to change it. */
function DeviceLine({ push, onTurnOn }: { push: ReturnType<typeof useWebPush>; onTurnOn: () => void }) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  if (Platform.OS !== 'web' || push.state === null || push.state === 'on') return null;
  const words = push.state === 'blocked' ? 'deviceBlocked' : push.state === 'unsupported' || push.state === 'iosOld' ? 'deviceCannot' : 'deviceOff';
  return (
    <View style={[styles.device, { backgroundColor: semantic.warning.surface, borderRadius: theme.radius.field }]} testID="team-alerts-device">
      <View style={styles.line}>
        <Icon name="bell" size={18} color={semantic.warning.pressed} />
        <Text variant="small" style={[styles.flex, { color: semantic.warning.pressed }]}>
          {t(`teamAlerts.${words}`)}
        </Text>
      </View>
      {push.state === 'off' ? <Button label={t('webPush.turnOn')} size="sm" icon="bell" loading={push.busy} onPress={onTurnOn} testID="team-alerts-turn-on" /> : null}
      {push.state === 'iosInstall' ? (
        <Button label={t('teamAlerts.showHow')} size="sm" variant="secondary" icon="smartphone" onPress={() => router.push('/add-to-phone')} testID="team-alerts-show-how" />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.lg },
  texts: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  device: { padding: spacing.md, gap: spacing.sm, alignItems: 'flex-start' },
  line: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
});
