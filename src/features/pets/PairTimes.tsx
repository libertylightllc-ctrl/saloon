/** "Bath: Sami, 10:00 AM to 10:35 AM" and "Groom: Rana, ..." for the time chosen (Release 6B). */
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, Text } from '@/ui';

import { nameOf, type SlotPerson } from './pair';

export function PairTimes({ person, startsAt, minutes, people, testID }: {
  person: SlotPerson | undefined;
  /** When this pet starts. */
  startsAt: string | null;
  /** The whole visit of this pet. */
  minutes: number;
  people: readonly { id: string; full_name: string }[] | undefined;
  testID: string;
}) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const groomer = nameOf(people, person?.employee_id);
  if (!person || !startsAt || !groomer) return null;
  const at = (min: number) => dates.at(new Date(new Date(startsAt).getTime() + min * 60_000).toISOString(), business.timezone, 'HH:mm');
  const bather = person.one_person ? null : nameOf(people, person.bather_id);
  const line = (part: 'bath' | 'groom', name: string, from: number, to: number) =>
    t('pets.pair.partTimes', { part: t(`pets.pair.${part}`), name, from: at(from), to: at(to) });
  return (
    <Card variant="tinted" style={styles.box} testID={testID}>
      {bather && person.bath_min ? (
        <>
          <Text variant="small" color="textOnTint">{line('bath', bather, 0, person.bath_min)}</Text>
          <Text variant="small" color="textOnTint">{line('groom', groomer, person.bath_min, minutes)}</Text>
        </>
      ) : (
        <Text variant="small" color="textOnTint">{t('pets.pair.doesAll', { name: groomer })}</Text>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({ box: { gap: 2, alignItems: 'stretch', padding: spacing.md } });
