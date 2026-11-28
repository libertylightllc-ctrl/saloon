import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BILLING_LENGTHS, lengthTotal } from '@/config/pricing';
import { useAdminPlanAction, type AdminSalon } from '@/features/plan/api';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, FormError, MoneyInput, PillTabs, Text, TextField, useToast } from '@/ui';

import { AccessForm } from './AccessForm';
import { useCloseSalon } from './api';
import { MessageOwner } from './MessageOwnerSheet';
import { TestSalonSwitch } from './TestSalonSwitch';

const MONTHS = [1, 6, 12] as const;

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
  return (
    <View style={styles.sheet}>
      <Button label={t('console.salons.history')} icon="fileText" variant="secondary" size="md" onPress={onHistory} testID="console-salon-history" />
      <TestSalonSwitch salon={salon} />
      {salon.owner_deleted_at ? null : <ContactOwner salon={salon} onSent={onDone} />}
      <AccessForm salon={salon} onDone={onDone} />
      <SalonPlanForm salon={salon} onDone={onDone} />
      {closed ? null : <CloseSalon salon={salon} onDone={onDone} />}
    </View>
  );
}

/** C3: WhatsApp (only if they agreed) and email to the owner, in their language with the salon's name, logged first. */
function ContactOwner({ salon, onSent }: { salon: AdminSalon; onSent: () => void }) {
  const { t } = useTranslation();
  const dates = useDates();
  const at = (iso: string) => dates.at(iso, salon.timezone, 'd MMM yyyy');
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
    </View>
  );
}

/** Record a plan payment (it runs from today, or from the current end) or end a plan (a note is needed). */
function SalonPlanForm({ salon, onDone }: { salon: AdminSalon; onDone: () => void }) {
  // The salon's own monthly price (by its people): AED in the UAE, USD elsewhere.
  const price = salon.monthly_minor;
  const currency = salon.plan_currency;
  const { t } = useTranslation();
  const toast = useToast();
  const action = useAdminPlanAction();
  const [months, setMonths] = useState<number>(salon.requested_months ?? 1);
  // A length's price with its discount (6 at 10% off, 12 for the price of 10), as the owner's plan page shows it.
  const priceFor = (m: number) => lengthTotal(price, BILLING_LENGTHS.find((l) => l.months === m) ?? { months: m, payTenths: m * 10 });
  const [amount, setAmount] = useState<number | null>(priceFor(salon.requested_months ?? 1));
  const [note, setNote] = useState('');

  return (
    <View style={styles.sheet}>
      <PillTabs<string>
        items={MONTHS.map((m) => ({ key: String(m), label: t(`plan.monthsOption.${m}` as 'plan.monthsOption.1') }))}
        value={String(months)}
        onChange={(v) => {
          setMonths(Number(v));
          setAmount(priceFor(Number(v)));
        }}
        testID="admin-months"
      />
      <MoneyInput label={t('admin.amount')} value={amount} onChange={setAmount} currency={currency} testID="admin-amount" />
      <TextField label={t('admin.note')} placeholder={t('admin.notePlaceholder')} value={note} onChangeText={setNote} testID="admin-note" />
      <FormError error={action.error} />
      <Button
        label={t('admin.recordPayment', { total: formatMoney(amount ?? 0, currency) })}
        loading={action.isPending}
        disabled={amount === null}
        onPress={() =>
          action.mutate(
            { business: salon.business_id, action: 'activate', months, amount_minor: amount ?? 0, note },
            {
              onSuccess: () => {
                toast(t('admin.activated', { name: salon.name }));
                onDone();
              },
            },
          )
        }
        testID="admin-activate"
      />
      {salon.active ? (
        <Button
          label={t('admin.endPlan')}
          variant="ghost"
          disabled={note.trim().length < 3}
          onPress={() =>
            action.mutate(
              { business: salon.business_id, action: 'end', note },
              {
                onSuccess: () => {
                  toast(t('admin.ended', { name: salon.name }));
                  onDone();
                },
              },
            )
          }
          testID="admin-end"
        />
      ) : null}
      <Text variant="small" color="textSecondary">
        {t('admin.hint')}
      </Text>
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
