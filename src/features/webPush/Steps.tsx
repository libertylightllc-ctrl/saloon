/**
 * Numbered steps for the device guides (Add Saloqo To Your Phone, the iPhone guide and the blocked steps on the
 * Notifications screen). Each guide shows only this device's steps (the owner's Web Push brief, 16 Dec 2026).
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing, useTheme } from '@/theme';
import { Text } from '@/ui';

import { GUIDE_STEPS, type DeviceKind } from './device';

export function Steps({ lines, testID }: { lines: string[]; testID?: string }) {
  const theme = useTheme();
  return (
    <View style={styles.list} testID={testID}>
      {lines.map((line, i) => (
        <View key={line} style={styles.step}>
          <View style={[styles.number, { backgroundColor: theme.colors.primary50, borderRadius: theme.radius.pill }]}>
            <Text variant="small" color="primaryText">
              {String(i + 1)}
            </Text>
          </View>
          <Text style={styles.flex}>{line}</Text>
        </View>
      ))}
    </View>
  );
}

/** How to add Saloqo on this device: its steps, or one line where this browser cannot. */
export function useDeviceSteps(kind: DeviceKind): { lines: string[]; instead: string | null } {
  const { t } = useTranslation();
  const count = GUIDE_STEPS[kind];
  if (count) {
    const lines = Array.from({ length: count }, (_, i) =>
      t(`addToPhone.steps.${kind}.step${i + 1}` as 'addToPhone.steps.iphoneSafari.step1'),
    );
    return { lines, instead: null };
  }
  const instead = kind === 'iphoneOther' ? 'otherIphone' : kind === 'androidOther' ? 'otherAndroid' : 'other';
  return { lines: [], instead: t(`addToPhone.${instead}`) };
}

/** Allowing notifications again after they were blocked: Chrome on Android, the iPhone's Settings app, or a computer. */
export function useBlockedSteps(kind: DeviceKind): string[] {
  const { t } = useTranslation();
  const set = kind === 'androidChrome' ? 'androidChrome' : kind.startsWith('iphone') ? 'iphone' : 'computer';
  const count = set === 'computer' ? 3 : 4;
  return Array.from({ length: count }, (_, i) =>
    t(`webPush.blocked.${set}.step${i + 1}` as 'webPush.blocked.iphone.step1'),
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  number: { width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  flex: { flex: 1 },
});
