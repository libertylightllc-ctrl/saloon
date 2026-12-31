/**
 * Home card "Get Alerts For New Online Bookings" (the owner's Web Push brief, 16 Dec 2026). Only on the website, only
 * for the people who get those alerts (the owner, the branch's managers and front desk, a stylist for their own bookings;
 * the owner's rule of 29 Dec 2026, migration 243), and only until this device is on or the card is dismissed; it comes
 * back 7 days after Not Now. When alerts were on here and stopped by themselves, everyone sees "Alerts Are Off On This
 * Device" instead; never after a person turned them off or signed out.
 */
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing, useTheme } from '@/theme';
import { Button, Card, Icon, Text, useToast } from '@/ui';

import { cardHidden, readDismissed, writeDismissed } from './cardDismiss';
import { useAlertsStopped, useGetsOnlineBookingAlerts, useWebPush } from './useWebPush';

export function AlertsCard({ stopped, otherwise = null }: { stopped?: boolean; otherwise?: ReactNode }) {
  if (Platform.OS !== 'web') return otherwise;
  return <WebAlertsCard only={stopped ? 'stopped' : 'offer'} otherwise={otherwise} />;
}

/** Home has it twice: "stopped" at the top, where it is seen, and the offer in its turn. */
export function WebAlertsCard({ only, otherwise = null }: { only: 'stopped' | 'offer'; otherwise?: ReactNode }) {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const toast = useToast();
  const { branch, member } = useWorkspace();
  const wanted = useGetsOnlineBookingAlerts(branch.id, member.id);
  const push = useWebPush();
  // Decided when Home opens: hidden for 7 days after Not Now.
  const [hidden, setHidden] = useState(() => cardHidden(readDismissed(member.id), Date.now()));
  const [hiddenStop, setHiddenStop] = useState(() => cardHidden(readDismissed(`${member.id}_off`), Date.now()));
  const stopped = useAlertsStopped(push.state);

  // Off on this device, or it needs the Home Screen (iPhone) or the browser's settings (blocked) first.
  const offered = push.state === 'off' || push.state === 'iosInstall' || push.state === 'blocked';
  if (stopped === 'checking' || push.state === null) return null;
  if (!offered) return otherwise;
  const off = stopped === 'stopped';
  if (off !== (only === 'stopped')) return otherwise;
  if (!off && !hidden && wanted.isPending) return null;
  if (off ? hiddenStop : wanted.data !== true || hidden) return otherwise;

  const turnOn = async () => {
    if (push.state !== 'off') {
      router.push('/notification-settings');
      return;
    }
    const result = await push.turnOn();
    if (result === 'on') toast(t('webPush.turnedOn'));
    else if (result === 'error') toast(t('webPush.failed'), 'error');
    else if (result === 'blocked') router.push('/notification-settings');
  };
  const notNow = () => {
    writeDismissed(off ? `${member.id}_off` : member.id, Date.now());
    if (off) setHiddenStop(true);
    else setHidden(true);
  };

  return (
    <Card variant="tinted" testID={off ? 'home-alerts-off' : 'home-alerts-card'}>
      <View style={styles.gap}>
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.pill }]}>
            <Icon name="bell" size={20} color={theme.colors.primaryText} />
          </View>
          <View style={styles.flex}>
            <Text variant="h4">{t(off ? 'webPush.card.offTitle' : 'webPush.card.title')}</Text>
            <Text color="textSecondary">{t(off ? 'webPush.card.offBody' : 'webPush.card.body')}</Text>
          </View>
        </View>
        <View style={styles.buttons}>
          <Button label={t('webPush.card.turnOn')} size="sm" icon="bell" loading={push.busy} onPress={() => void turnOn()} testID="home-alerts-turn-on" />
          <Button label={t('webPush.card.notNow')} size="sm" variant="ghost" onPress={notNow} testID="home-alerts-not-now" />
        </View>
        <Button
          label={t('addToPhone.title')}
          size="sm"
          variant="ghost"
          icon="smartphone"
          onPress={() => router.push('/add-to-phone')}
          testID="home-alerts-add-to-phone"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  gap: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1, gap: spacing.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
