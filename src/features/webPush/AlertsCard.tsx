/**
 * Home card "Get Alerts For New Online Bookings" (Arafath's Web Push brief, 16 Dec 2026). Only on the website, only
 * for the people who get those alerts (the branch's managers and front desk, a stylist for their own bookings, and the
 * owner only when the branch has no manager and no front desk login; his rule of 16 Dec, migration 161), and only
 * until this device is on or the card is dismissed; it comes back 7 days after Not Now.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { spacing, useTheme } from '@/theme';
import { Button, Card, Icon, Text, useToast } from '@/ui';

import { cardHidden, readDismissed, writeDismissed } from './cardDismiss';
import { useGetsOnlineBookingAlerts, useWebPush } from './useWebPush';

export function AlertsCard() {
  if (Platform.OS !== 'web') return null;
  return <WebAlertsCard />;
}

export function WebAlertsCard() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const toast = useToast();
  const { branch, member } = useWorkspace();
  const wanted = useGetsOnlineBookingAlerts(branch.id, member.id);
  const push = useWebPush();
  // Decided when Home opens: hidden for 7 days after Not Now.
  const [hidden, setHidden] = useState(() => cardHidden(readDismissed(member.id), Date.now()));

  // Off on this device, or it needs the Home Screen (iPhone) or the browser's settings (blocked) first.
  const offered = push.state === 'off' || push.state === 'iosInstall' || push.state === 'blocked';
  if (wanted.data !== true || !offered || hidden) return null;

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
    writeDismissed(member.id, Date.now());
    setHidden(true);
  };

  return (
    <Card variant="tinted" testID="home-alerts-card">
      <View style={styles.gap}>
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: theme.colors.surface, borderRadius: theme.radius.pill }]}>
            <Icon name="bell" size={20} color={theme.colors.primaryText} />
          </View>
          <View style={styles.flex}>
            <Text variant="h4">{t('webPush.card.title')}</Text>
            <Text color="textSecondary">{t('webPush.card.body')}</Text>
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
