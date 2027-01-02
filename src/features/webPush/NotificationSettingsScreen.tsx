/**
 * More → Notifications (the owner's Web Push brief, 16 Dec 2026): this device's website notifications, On, Off or
 * Blocked. The browser is asked only when the person taps Turn On Notifications. iPhone Safari outside the Home
 * Screen gets the Add to Home Screen guide instead; a blocked browser gets the steps to allow them again.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { TeamAlertsCard } from '@/features/teamAlerts/TeamAlertsCard';
import { spacing, useTheme, type Tone } from '@/theme';
import { Button, Card, HeaderBand, Icon, MenuGroup, MenuRow, Screen, StatusPill, Text, useToast } from '@/ui';

import { deviceKind, deviceLabel } from './device';
import { Steps, useBlockedSteps, useDeviceSteps } from './Steps';
import { useWebPush } from './useWebPush';
import type { PushState } from './webPush';

const userAgent = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent);
const touchPoints = () => (typeof navigator === 'undefined' ? 0 : (navigator.maxTouchPoints ?? 0));

const PILL: Record<PushState, { tone: Tone; label: 'on' | 'off' | 'blocked' | 'unsupported' }> = {
  on: { tone: 'success', label: 'on' },
  off: { tone: 'neutral', label: 'off' },
  iosInstall: { tone: 'neutral', label: 'off' },
  blocked: { tone: 'error', label: 'blocked' },
  iosOld: { tone: 'neutral', label: 'unsupported' },
  unsupported: { tone: 'neutral', label: 'unsupported' },
};

export function NotificationSettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const toast = useToast();
  const push = useWebPush();
  const kind = deviceKind(userAgent(), touchPoints());
  const state = push.state;

  const turnOn = async () => {
    const result = await push.turnOn();
    if (result === 'on') toast(t('webPush.turnedOn'));
    else if (result === 'error') toast(t('webPush.failed'), 'error');
  };
  const turnOff = async () => {
    const result = await push.turnOff();
    toast(result === 'error' ? t('errors.unknown') : t('webPush.turnedOff'), result === 'error' ? 'error' : 'success');
  };
  const sendTest = async () => {
    const result = await push.sendTest();
    toast(result === 'error' ? t('errors.unknown') : t('webPush.testSent'), result === 'error' ? 'error' : 'success');
  };

  return (
    <Screen header={<HeaderBand title={t('webPush.title')} onBack />}>
      <View style={styles.body}>
        <Text color="textSecondary">{t('webPush.intro')}</Text>
        <Card testID="push-device">
          <View style={styles.gap}>
            <View style={styles.row}>
              <Icon name="bell" size={22} color={theme.colors.primaryText} />
              <View style={styles.flex}>
                <Text variant="h4">{t('webPush.thisDevice')}</Text>
                {Platform.OS === 'web' ? (
                  <Text variant="small" color="textSecondary" testID="push-device-label">
                    {deviceLabel(userAgent(), touchPoints())}
                  </Text>
                ) : null}
              </View>
              {state ? (
                <View testID={`push-state-${state}`}>
                  <StatusPill tone={PILL[state].tone} label={t(`webPush.state.${PILL[state].label}`)} />
                </View>
              ) : null}
            </View>
            {state ? <Text testID="push-explain">{t(`webPush.explain.${state}`)}</Text> : null}
            {state === 'off' ? (
              <Button label={t('webPush.turnOn')} icon="bell" loading={push.busy} onPress={() => void turnOn()} testID="push-turn-on" />
            ) : null}
            {state === 'on' ? (
              <View style={styles.buttons}>
                <Button label={t('webPush.sendTest')} variant="secondary" icon="send" loading={push.busy} onPress={() => void sendTest()} testID="push-send-test" />
                <Button label={t('webPush.turnOff')} variant="outline" disabled={push.busy} onPress={() => void turnOff()} testID="push-turn-off" />
                <Text variant="small" color="textSecondary" testID="push-sign-out-note">
                  {t('webPush.signOutNote')}
                </Text>
              </View>
            ) : null}
          </View>
        </Card>
        <TeamAlertsCard push={push} onTurnOn={() => void turnOn()} />
        {state === 'iosInstall' ? <IphoneGuide kind={kind} /> : null}
        {state === 'blocked' ? <BlockedGuide kind={kind} onCheck={push.check} /> : null}
        <Text variant="small" color="textSecondary">
          {t('webPush.whatYouGet')}
        </Text>
        <MenuGroup>
          <MenuRow icon="smartphone" index={1} last label={t('addToPhone.title')} onPress={() => router.push('/add-to-phone')} testID="push-add-to-phone" />
        </MenuGroup>
      </View>
    </Screen>
  );
}

/** iPhone: notifications only from the Home Screen (iOS 16.4 or later). */
function IphoneGuide({ kind }: { kind: ReturnType<typeof deviceKind> }) {
  const { t } = useTranslation();
  const steps = useDeviceSteps(kind);
  return (
    <Card testID="push-iphone-guide">
      <View style={styles.gap}>
        <Text variant="h4">{t('webPush.iphone.title')}</Text>
        {steps.instead ? <Text>{steps.instead}</Text> : null}
        <Steps lines={[...steps.lines, t('webPush.iphone.open'), t('webPush.iphone.tap')]} />
        <Text variant="small" color="textSecondary">
          {t('webPush.iphone.needs')}
        </Text>
      </View>
    </Card>
  );
}

function BlockedGuide({ kind, onCheck }: { kind: ReturnType<typeof deviceKind>; onCheck: () => void }) {
  const { t } = useTranslation();
  return (
    <Card testID="push-blocked-guide">
      <View style={styles.gap}>
        <Text variant="h4">{t('webPush.blocked.title')}</Text>
        <Steps lines={useBlockedSteps(kind)} />
        <Button label={t('webPush.checkAgain')} variant="outline" icon="rotate" onPress={onCheck} testID="push-check-again" />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  gap: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
  buttons: { gap: spacing.md },
});
