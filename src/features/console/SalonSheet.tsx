import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { AdminSalon } from '@/features/plan/api';
import { spacing } from '@/theme';
import { Button, FormError, Text, TextField, useToast } from '@/ui';

import { AccessForm } from './AccessForm';
import { useCloseSalon } from './api';
import { ReopenSalon } from './ReopenSalon';
import { SalonConsents } from './SalonConsents';
import { SalonData } from './SalonData';
import { MessageOwner } from './MessageOwnerSheet';
import { OwnerMails } from './OwnerMails';
import { PlanRequestCard } from './PlanRequestCard';
import { PriceCountry } from './PriceCountry';
import { SalonInvoices } from './SalonInvoices';
import { SalonPlanForm } from './SalonPlanForm';
import { TypoNote } from './TypoNote';
import { TestSalonSwitch } from './TestSalonSwitch';
import { useConsoleTime } from './zone';

/** A salon's sheet in Console → Salons: its history, test switch, free time or pilot, plan payments, and closing. */
export function SalonSheet({
  salon,
  closed,
  onDone,
  onHistory,
}: {
  salon: AdminSalon;
  /** Closed, or its owner's login switched off (the stats say so). */
  closed: boolean;
  onDone: () => void;
  onHistory: () => void;
}) {
  const { t } = useTranslation();
  const logins = salon.staff + (salon.owner_deleted_at ? 0 : 1);
  return (
    <View style={styles.sheet}>
      {/* The size of the salon at a glance (owner, 29 Dec 2026), and an address that emails may never reach. */}
      <Text variant="bodyStrong" testID="console-salon-counts">
        {t('console.salons.contact.counts', { branches: salon.branches, logins, staff: salon.staff })}
      </Text>
      <TypoNote email={salon.email} />
      <Button label={t('console.salons.history')} icon="fileText" variant="secondary" size="md" onPress={onHistory} testID="console-salon-history" />
      <TestSalonSwitch salon={salon} />
      {salon.owner_deleted_at ? null : <ContactOwner salon={salon} onSent={onDone} />}
      <AccessForm salon={salon} onDone={onDone} />
      {/* C4: a waiting request is answered on its own card, the payment form in it. */}
      {salon.requested_at ? <PlanRequestCard salon={salon} onDone={onDone} /> : <SalonPlanForm salon={salon} onDone={onDone} />}
      <PriceCountry salon={salon} />
      <SalonInvoices businessId={salon.business_id} />
      {/* Still-open brief, Part 3.2: data requests. */}
      <SalonData salon={salon} />
      {/* Part 3.4: its owners' terms and consent records. */}
      <SalonConsents salon={salon} />
      {/* C5: a closed salon can be reopened; one only switched off (no owner login on) is not "closed" here. */}
      {salon.closed_at ? <ReopenSalon salon={salon} onDone={onDone} /> : closed ? null : <CloseSalon salon={salon} onDone={onDone} />}
    </View>
  );
}

/** C3: WhatsApp (only if they agreed) and email to the owner, in their language with the salon's name, logged first. */
function ContactOwner({ salon, onSent }: { salon: AdminSalon; onSent: () => void }) {
  const { t } = useTranslation();
  const at = useConsoleTime().day;
  return (
    <View style={styles.sheet} testID="console-contact-owner">
      <Text variant="bodyStrong">{t('console.salons.contact.title')}</Text>
      {salon.whatsapp && salon.whatsapp_ok_at ? (
        <Text variant="small" color="textSecondary">
          {t('console.salons.contact.whatsappSince', { phone: salon.whatsapp, date: at(salon.whatsapp_ok_at) })}
        </Text>
      ) : null}
      {salon.contacted_at ? (
        <Text variant="small" color="textSecondary" testID="console-contact-last">
          {t('console.salons.contact.last', { date: at(salon.contacted_at) })}
        </Text>
      ) : null}
      <MessageOwner salon={salon} onSent={onSent} />
      <OwnerMails business={salon.business_id} />
    </View>
  );
}

/** Close the salon for good: its logins switched off and its plan ended, every record kept. */
function CloseSalon({ salon, onDone }: { salon: AdminSalon; onDone: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const close = useCloseSalon();
  const [note, setNote] = useState('');
  return (
    <View style={styles.sheet}>
      <Text variant="bodyStrong">{t('console.salons.close')}</Text>
      <Text variant="small" color="textSecondary">
        {t('console.salons.closeHint')}
      </Text>
      <TextField label={t('console.salons.closeReason')} value={note} onChangeText={setNote} maxLength={200} testID="console-close-reason" />
      <FormError error={close.error} />
      <Button
        label={t('console.salons.close')}
        icon="lock"
        variant="danger"
        disabled={note.trim().length < 3}
        loading={close.isPending}
        onPress={() =>
          close.mutate(
            { business: salon.business_id, note },
            {
              onSuccess: () => {
                toast(t('console.salons.closedToast', { name: salon.name }));
                onDone();
              },
            },
          )
        }
        testID="console-close-salon"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.lg },
});
