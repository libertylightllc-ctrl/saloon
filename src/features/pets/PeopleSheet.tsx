/** Change People (Release 6B): who baths and who grooms a pet that has not started. The database checks they are free. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCatalog } from '@/features/catalog/api';
import { useEmployees, type Appointment } from '@/features/queue/api';
import { takesClients } from '@/features/staff/roles';
import { spacing } from '@/theme';
import { BottomSheet, Button, FormError, Text, useToast } from '@/ui';

import { bathMinutes } from './bathPart';
import type { Who } from './pair';
import { useSetPeople } from './pairApi';
import { PairPicker } from './PairPicker';
import { visitName } from './VisitPet';

export function PeopleSheet({ item, onClose }: { item: Appointment | null; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={item !== null} onClose={onClose} title={t('pets.pair.change')}>
      {item ? <Form key={item.id} item={item} onClose={onClose} /> : null}
    </BottomSheet>
  );
}

function Form({ item, onClose }: { item: Appointment; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch } = useWorkspace();
  const people = (useEmployees(branch.id).data ?? []).filter((e) => takesClients(e.role_title));
  const services = useCatalog(business.id).data?.services;
  const save = useSetPeople(branch.id, business.id);
  const [who, setWho] = useState<Who>({ employeeId: item.employee_id, batherId: item.bather_id, onePerson: item.bather_id === null });
  const shared =
    item.bath_min !== null ||
      bathMinutes(item.appointment_services.map((s) => ({ minutes: s.duration_min ?? 0, bps: services?.find((x) => x.id === s.service_id)?.bath_time_bps ?? null }))) !== null;
  const bather = shared && !who.onePerson ? who.batherId : null;
  // A booking for two people names both; a pet that waits here can still take whoever is free for the groom.
  const incomplete = shared && !who.onePerson && (!who.batherId || (item.status === 'booked' && !who.employeeId));
  const same = who.employeeId === item.employee_id && bather === item.bather_id;
  return (
    <View style={styles.stack} testID="people-sheet">
      <Text variant="h4">{visitName(item, t('queue.guest'))}</Text>
      <PairPicker value={who} onChange={setWho} people={people} shared={shared} testID="staff" />
      {incomplete ? <Text color="textSecondary">{t('pets.pair.needBoth')}</Text> : null}
      <FormError error={save.error} />
      <Button
        label={t('common.save')}
        loading={save.isPending}
        disabled={incomplete || same}
        onPress={() =>
          save.mutate(
            { id: item.id, employee_id: who.employeeId, bather_id: bather },
            {
              onSuccess: () => {
                toast(t('pets.pair.changed'));
                onClose();
              },
            },
          )
        }
        testID="people-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({ stack: { gap: spacing.lg } });
