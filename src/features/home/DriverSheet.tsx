/** Change Driver (Release 6B): who goes to a pet's home and does every pet of that visit, at the same time. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { useSetVisitPerson } from '@/features/pets/pairApi';
import { PeopleRow } from '@/features/pets/PairPicker';
import { useEmployees } from '@/features/queue/api';
import { takesClients } from '@/features/staff/roles';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, useToast } from '@/ui';

interface Trip {
  id: string;
  employee_id: string | null;
  customer_name: string | null;
}

export function DriverSheet({ visit, onClose }: { visit: Trip | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={visit !== null} onClose={onClose} title={t('pets.van.change')}>
      {visit ? <Form key={visit.id} visit={visit} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Form({ visit, onClose }: { visit: Trip; onClose: () => void }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const people = (useEmployees(branch.id).data ?? []).filter((e) => takesClients(e.role_title));
  const save = useSetVisitPerson(branch.id, business.id);
  const [who, setWho] = useState(visit.employee_id);
  return (
    <View style={styles.stack} testID="driver-sheet">
      <Text variant="h4">{visit.customer_name ?? t('queue.guest')}</Text>
      <Text color="textSecondary">{t('pets.van.oneVisit')}</Text>
      <PeopleRow label={null} any={terms.anyStaff} people={people} value={who} onPick={setWho} testID="driver" />
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        loading={save.isPending}
        disabled={who === visit.employee_id}
        onPress={() =>
          save.mutate(
            { id: visit.id, employeeId: who },
            {
              onSuccess: () => {
                toast(t('pets.pair.changed'));
                onClose();
              },
            },
          )
        }
        testID="driver-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
