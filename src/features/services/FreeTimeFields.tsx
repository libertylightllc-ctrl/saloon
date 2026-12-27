/** Free Time Inside A Service, in a service's form (Release 7 A-2): work, free, work. Advanced and Team; not for pets. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { freeProblem, type FreeTimeDraft } from '@/features/catalog/freeTime';
import { LockNote } from '@/features/plan/PlanLock';
import { WholeField } from '@/features/prepaid/fields';
import { spacing } from '@/theme';
import { SwitchRow, Text } from '@/ui';

export function FreeTimeFields({ value, onChange, minutes, showMissing }: {
  value: FreeTimeDraft;
  onChange: (value: FreeTimeDraft) => void;
  /** The service's own minutes, as typed. */
  minutes: number;
  showMissing: boolean;
}) {
  const { t } = useTranslation();
  const problem = freeProblem(value, minutes);
  const set = value.after !== null && value.free !== null;
  return (
    <View style={styles.stack} testID="service-free-time">
      <View style={styles.head}>
        <Text variant="bodyStrong">{t('freeTime.title')}</Text>
        <Text variant="small" color="textSecondary">
          {t('freeTime.hint')}
        </Text>
      </View>
      <LockNote feature="free_time">
        <View style={styles.pair}>
          <View style={styles.flex}>
            <WholeField label={t('freeTime.before')} value={value.after} min={5} max={595} onChange={(after) => onChange({ ...value, after })} testID="free-before" />
          </View>
          <View style={styles.flex}>
            <WholeField label={t('freeTime.free')} value={value.free} min={5} max={480} onChange={(free) => onChange({ ...value, free })} testID="free-minutes" />
          </View>
        </View>
        {problem && (set || showMissing) ? (
          <Text variant="small" color="primaryText" testID="free-problem">
            {t(`freeTime.${problem}`, { minutes })}
          </Text>
        ) : null}
        {set && !problem ? (
          <>
            <Text variant="small" color="textSecondary" testID="free-rest">
              {t('freeTime.rest', { before: value.after, free: value.free, after: minutes - value.after! - value.free! })}
            </Text>
            <SwitchRow label={t('freeTime.online')} hint={t('freeTime.onlineHint')} value={value.online} onChange={(online) => onChange({ ...value, online })} testID="free-online" />
          </>
        ) : null}
      </LockNote>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  head: { gap: 2 },
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  flex: { flex: 1, minWidth: 0 },
});
