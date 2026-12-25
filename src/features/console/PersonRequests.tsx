import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { phoneInLine } from '@/lib/phone';
import { spacing } from '@/theme';
import { Button, FormError, ListRow, StatusPill, Text, TextField, useToast } from '@/ui';

import { useErasePerson, useExportPerson, usePeople, type Person } from './dataApi';

/**
 * One person's data on request (still-open brief, Part 3.2): find a customer or a staff member by name or phone, then
 * export everything about them, or delete their personal data (typed DELETE). Their sales, bookings, attendance and
 * pay stay for the salon's books, under "Deleted customer" / "Former staff member".
 */
export function PersonRequests({ salon, reason, ready }: { salon: AdminSalon; reason: string; ready: boolean }) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const people = usePeople(salon.business_id, search);
  const exportPerson = useExportPerson();
  const [erasing, setErasing] = useState<Person | null>(null);
  // Held here: the person drops out of the list once their name is gone.
  const erase = useErasePerson();
  const [erased, setErased] = useState<Person | null>(null);
  const toast = useToast();
  return (
    <View style={styles.box}>
      <Text variant="bodyStrong">{t('console.data.person')}</Text>
      <TextField label={t('console.data.search')} value={search} onChangeText={setSearch} maxLength={60} testID="console-data-search" />
      <FormError error={people.error ?? exportPerson.error} />
      {erased ? (
        <Text variant="bodyStrong" testID="console-person-erased">
          {t(`console.data.erasedLine.${erased.kind}`, { name: erased.name })}
        </Text>
      ) : null}
      {search.trim().length >= 2 && people.data?.length === 0 ? <Text color="textSecondary">{t('console.data.noPeople')}</Text> : null}
      {(people.data ?? []).map((p) => (
        <View key={`${p.kind}-${p.id}`} style={styles.box}>
          <ListRow
            title={p.name}
            testID={`console-person-${p.kind}-${p.name}`}
            meta={[[t(`console.data.kind.${p.kind}`), phoneInLine(p.phone, null), p.detail].filter(Boolean).join(' · ')]}
            badges={p.erased_at ? <StatusPill status="cancelled" label={t('console.data.erased')} /> : undefined}
            trailing={
              p.erased_at ? undefined : (
                <View style={styles.row}>
                  <Button
                    label={t('console.data.exportPerson')}
                    icon="download"
                    variant="ghost"
                    size="sm"
                    disabled={!ready}
                    loading={exportPerson.isPending && exportPerson.variables?.person.id === p.id}
                    onPress={() => exportPerson.mutate({ salon, person: p, reason }, { onSuccess: () => toast(t('console.data.exportedPerson')) })}
                    testID={`console-person-export-${p.name}`}
                  />
                  <Button
                    label={t('console.data.erasePerson')}
                    variant="ghost"
                    size="sm"
                    disabled={!ready}
                    onPress={() => {
                      erase.reset();
                      setErasing(p);
                    }}
                    testID={`console-person-erase-${p.name}`}
                  />
                </View>
              )
            }
          />
          {erasing?.id === p.id ? (
            <ErasePerson
              person={p}
              reason={reason}
              pending={erase.isPending}
              error={erase.error}
              onCancel={() => setErasing(null)}
              onConfirm={(confirm) =>
                erase.mutate(
                  { businessId: salon.business_id, person: p, reason, confirm },
                  {
                    onSuccess: () => {
                      setErasing(null);
                      setErased(p);
                      toast(t('console.data.erasedToast'));
                    },
                  },
                )
              }
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}

/** What is deleted and what stays, then DELETE typed. */
function ErasePerson({
  person,
  reason,
  pending,
  error,
  onCancel,
  onConfirm,
}: {
  person: Person;
  reason: string;
  pending: boolean;
  error: unknown;
  onCancel: () => void;
  onConfirm: (typed: string) => void;
}) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState('');
  return (
    <View style={styles.box} testID="console-person-erase-confirm">
      <Text variant="bodyStrong">{t('console.data.eraseTitle', { name: person.name })}</Text>
      <Text color="textSecondary">{t(`console.data.eraseBody.${person.kind}`)}</Text>
      <TextField label={t('console.data.typeDelete')} value={typed} onChangeText={setTyped} autoCapitalize="characters" testID="console-person-erase-type" />
      <FormError error={error} />
      <View style={styles.row}>
        <Button
          label={t('console.data.eraseYes')}
          variant="danger"
          disabled={typed.trim() !== 'DELETE' || reason.trim().length < 3}
          loading={pending}
          onPress={() => onConfirm(typed)}
          testID="console-person-erase-yes"
        />
        <Button label={t('common.cancel')} variant="ghost" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
