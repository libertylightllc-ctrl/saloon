/**
 * More → Add Saloqo To Your Phone (the owner's Web Push brief, 16 Dec 2026): how to put the website on this device's
 * Home Screen or Dock, so it opens full screen from its own icon. Only this device's steps are shown.
 */
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { Card, HeaderBand, Icon, MenuGroup, MenuRow, Screen, Text } from '@/ui';

import { deviceKind, GUIDE_STEPS } from './device';
import { Steps, useDeviceSteps } from './Steps';
import { isStandalone } from './webPush';

export function AddToPhoneScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const theme = useTheme();
  const kind = deviceKind(
    typeof navigator === 'undefined' ? '' : navigator.userAgent,
    typeof navigator === 'undefined' ? 0 : (navigator.maxTouchPoints ?? 0),
  );
  const steps = useDeviceSteps(kind);
  const installed = isStandalone();

  return (
    <Screen header={<HeaderBand title={t('addToPhone.title')} onBack />}>
      <View style={styles.body}>
        <Text color="textSecondary">{t('addToPhone.intro')}</Text>
        {installed ? (
          <Card variant="tinted" testID="add-to-phone-installed">
            <View style={styles.row}>
              <Icon name="circleCheck" size={22} color={theme.colors.primaryText} />
              <Text style={styles.flex}>{t('addToPhone.installed')}</Text>
            </View>
          </Card>
        ) : (
          <Card testID={`add-to-phone-${kind}`}>
            <View style={styles.gap}>
              {GUIDE_STEPS[kind] ? (
                <Text variant="h4">
                  {t('addToPhone.stepsFor', { device: t(`addToPhone.devices.${kind}` as 'addToPhone.devices.iphoneSafari') })}
                </Text>
              ) : null}
              {steps.instead ? <Text>{steps.instead}</Text> : <Steps lines={steps.lines} testID="add-to-phone-steps" />}
              {GUIDE_STEPS[kind] ? (
                <Text variant="small" color="textSecondary">
                  {t('addToPhone.then')}
                </Text>
              ) : null}
            </View>
          </Card>
        )}
        {Platform.OS === 'web' ? (
          <MenuGroup>
            <MenuRow icon="bell" index={0} last label={t('webPush.title')} onPress={() => router.push('/notification-settings')} testID="add-to-phone-notifications" />
          </MenuGroup>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  gap: { gap: spacing.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
