/** Who does a pet (Release 6B): a bather and a groomer, or one person. Without a shared service, one row of people. */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Choice } from '@/features/leave/parts';
import { useTerms } from '@/features/mode/useTerms';
import type { Employee } from '@/features/queue/api';
import { spacing } from '@/theme';
import { Chip, Text } from '@/ui';

import { bathPeople, groomPeople, type Who } from './pair';

export function PairPicker({ value, onChange, people, shared, walkIn = false, testID }: {
  value: Who;
  onChange: (value: Who) => void;
  people: readonly Employee[];
  /** The services have a bath's part. */
  shared: boolean;
  /** A walk-in: who baths can be chosen when the bath starts. */
  walkIn?: boolean;
  /** "staff", or "staff-Rex" with a choice for each pet. */
  testID: string;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const pair = shared && (walkIn || !value.onePerson);
  return (
    <View style={styles.stack}>
      {shared && !walkIn ? (
        <Choice<'pair' | 'one'>
          options={[
            { key: 'pair', label: t('pets.pair.title') },
            { key: 'one', label: t('pets.pair.one') },
          ]}
          value={value.onePerson ? 'one' : 'pair'}
          onChange={(key) => onChange({ ...value, onePerson: key === 'one' })}
          testID={`${testID}-mode`}
        />
      ) : null}
      {pair ? (
        <PeopleRow
          label={t('pets.pair.bath')}
          any={t(walkIn ? 'pets.start.later' : 'pets.pair.anyone')}
          people={bathPeople(people)}
          value={value.batherId}
          onPick={(batherId) => onChange({ ...value, batherId })}
          testID={testID.replace('staff', 'bather')}
        />
      ) : null}
      <PeopleRow
        label={pair ? t('pets.pair.groom') : null}
        any={pair && !walkIn ? t('pets.pair.anyone') : terms.anyStaff}
        people={shared ? groomPeople(people) : people}
        value={value.employeeId}
        onPick={(employeeId) => onChange({ ...value, employeeId })}
        testID={testID}
      />
    </View>
  );
}

/** One row of people to pick from; `any`: a first choice for nobody in particular. */
export function PeopleRow({ label, any, people, value, onPick, testID }: {
  label: string | null;
  any: string | null;
  people: readonly Employee[];
  value: string | null;
  onPick: (id: string | null) => void;
  testID: string;
}) {
  return (
    <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel={label ?? undefined}>
      {label ? <Text variant="small" weight="semibold" color="textSecondary">{label}</Text> : null}
      <View style={styles.wrap}>
        {any ? <Chip label={any} selected={value === null} onPress={() => onPick(null)} testID={`${testID}-any`} /> : null}
        {people.map((e) => (
          <Chip key={e.id} label={e.full_name} selected={value === e.id} onPress={() => onPick(e.id)} testID={`${testID}-${e.full_name}`} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  row: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
