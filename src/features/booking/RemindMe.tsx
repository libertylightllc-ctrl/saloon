import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { deviceKind } from '@/features/webPush/device';
import { Steps, useDeviceSteps } from '@/features/webPush/Steps';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, Icon, Text } from '@/ui';

import { SalonTime } from './SalonTime';
import { useRemindMe } from './useRemindMe';

/** Remind Me on the private booking link: when it will ring, one button, and on an iPhone the steps that come first. */
export function RemindMe({ token, times, timeZone }: { token: string; times: string[]; timeZone: string }) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const remind = useRemindMe(token, i18n.language);
  const kind = deviceKind(typeof navigator === 'undefined' ? '' : navigator.userAgent, typeof navigator === 'undefined' ? 0 : (navigator.maxTouchPoints ?? 0));
  const iphone = useDeviceSteps(kind);
  const { state } = remind;
  if (state === null || state === 'unsupported' || state === 'iosOld') return null;
  // An app's own browser on an iPhone cannot add a page to the Home Screen.
  const elsewhere = state === 'iosInstall' && kind === 'iphoneOther';
  return (
    <Card variant="outlined" style={styles.card} testID={`remind-card-${state}`}>
      <View style={styles.row}>
        <Icon name="bell" size={22} />
        <Text variant="bodyStrong" style={styles.flex}>
          {t(state === 'on' ? 'remind.on' : 'remind.title')}
        </Text>
      </View>
      <Text color="textSecondary">{t('remind.when')}</Text>
      <View testID="remind-times">
        {times.map((at) => (
          <Text key={at}>{dates.at(at, timeZone, 'EEE d MMM · HH:mm')}</Text>
        ))}
        <SalonTime timeZone={timeZone} at={times[0]} />
      </View>
      {state === 'iosInstall' ? (
        <>
          <Text>{t(elsewhere ? 'remind.safari' : 'remind.iphone')}</Text>
          {elsewhere ? null : <Steps lines={[...iphone.lines, t('remind.iphoneThen')]} testID="remind-steps" />}
        </>
      ) : state === 'blocked' ? (
        <Text>{t('remind.blocked')}</Text>
      ) : state === 'on' ? (
        <Button label={t('remind.off')} variant="ghost" loading={remind.busy} onPress={() => void remind.turnOff()} testID="remind-off" />
      ) : (
        <Button label={t('remind.title')} icon="bell" variant="secondary" loading={remind.busy} onPress={() => void remind.turnOn()} testID="remind-me" />
      )}
      <FormError error={remind.error} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
