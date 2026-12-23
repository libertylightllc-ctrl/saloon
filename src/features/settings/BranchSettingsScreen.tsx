import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { useSession, useWorkspace } from '@/features/auth/session';
import { paperOf, RECEIPT_PAPERS } from '@/features/sales/receiptPaper';
import { modeConfig } from '@/features/mode/modeConfig';
import { ModeCard } from '@/features/setup/ModeCard';
import { licenceLabelFor , isUae } from '@/lib/countries';
import { useSetBranchMode, useSetReminderNote, useUpdateBranch } from '@/features/team/api';
import { errorCode } from '@/lib/errors';
import { phoneOk, phoneToSave } from '@/lib/phone';
import { MODES, spacing, type Mode } from '@/theme';
import {
  Button,
  FormDaysField,
  FormError,
  FormMoneyField,
  FormTextField,
  HeaderBand,
  ListRow,
  Screen,
  SectionHeader,
  SwitchRow,
  Text,
  useToast,
} from '@/ui';

import { CountryCard } from './CountryCard';
import { GoogleReviewCard } from './GoogleReviewCard';
import { OnlineBookingCard } from './OnlineBookingCard';
import { RoomsCard } from './RoomsCard';
import { OpeningCashCard } from './OpeningCashCard';
import { RECEIPT_MODES, ReceiptOptions } from './ReceiptOptions';
import { SellerFields, sellerShape } from './SellerFields';

const whole = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, 'validation.number')
    .refine((v) => Number(v) >= min && Number(v) <= max, 'validation.range');

const schemaFor = (uae: boolean, country: string) =>
  z
    .object({
      name: z.string().trim().min(2, 'validation.required').max(80, 'validation.tooLong'),
      address: z.string().trim().max(200),
      phone: z.string().trim().refine((v) => phoneOk(v, country), 'validation.phone'),
      open_days: z.array(z.number()).min(1, 'validation.days'),
      ...sellerShape,
      waiting_target_min: whole(1, 240),
      cancel_cutoff_hours: whole(0, 168),
      reminder_note: z.string().trim().max(200, 'validation.tooLong'),
      default_deposit_minor: z.number().int().min(0).nullable(),
      block_insufficient_stock: z.boolean(),
      late_grace_min: whole(0, 120),
      require_hygiene_evidence: z.boolean(),
      receipt_mode: z.enum(RECEIPT_MODES),
      receipt_paper: z.enum(RECEIPT_PAPERS),
      card_on_receipts: z.boolean(),
    });
type Values = z.infer<ReturnType<typeof schemaFor>>;

/** The open days stored with the branch (weekday numbers, 0 = Sunday); every day if none are stored. */
function openDays(hours: unknown): number[] {
  const days = (hours as { days?: unknown } | null)?.days;
  const valid = Array.isArray(days) ? days.filter((d): d is number => Number.isInteger(d) && d >= 0 && d <= 6) : [];
  return valid.length ? valid : [0, 1, 2, 3, 4, 5, 6];
}

export function BranchSettingsScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const router = useRouter();
  const { reload } = useSession();
  const { business, branch } = useWorkspace();
  const uae = isUae(business.country_code);
  const schema = useMemo(() => schemaFor(uae, business.country_code), [uae, business.country_code]);
  const settings = branch.settings as Record<string, unknown>;
  const update = useUpdateBranch(branch.id);
  const setNote = useSetReminderNote(branch.id);
  const savedNote = typeof settings.reminder_note === 'string' ? settings.reminder_note : '';
  const setMode = useSetBranchMode(branch.id);
  const [nextMode, setNextMode] = useState<Mode | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: branch.name,
      address: branch.address ?? '',
      phone: branch.phone ?? '',
      open_days: openDays(branch.opening_hours),
      legal_name: branch.legal_name ?? '',
      licence_label: branch.licence_label ?? licenceLabelFor(business.country_code),
      licence_number: branch.licence_number ?? '',
      waiting_target_min: String(settings.waiting_target_min ?? 10),
      cancel_cutoff_hours: String(settings.cancel_cutoff_hours ?? 12),
      reminder_note: savedNote,
      default_deposit_minor: Number(settings.default_deposit_minor ?? 0) || null,
      block_insufficient_stock: settings.block_insufficient_stock === true,
      late_grace_min: String(settings.late_grace_min ?? 10),
      require_hygiene_evidence: settings.require_hygiene_evidence === true,
      receipt_mode: RECEIPT_MODES.find((m) => m === settings.receipt_mode) ?? 'simple',
      receipt_paper: paperOf(settings),
      card_on_receipts: settings.card_on_receipts !== false,
    },
  });

  const submit = form.handleSubmit((v) =>
    update.mutate(
      {
        name: v.name,
        address: v.address,
        phone: phoneToSave(v.phone, business.country_code),
        open_days: v.open_days,
        legal_name: v.legal_name,
        licence_label: v.licence_label,
        licence_number: v.licence_number,
        settings: {
          waiting_target_min: Number(v.waiting_target_min),
          cancel_cutoff_hours: Number(v.cancel_cutoff_hours),
          default_deposit_minor: v.default_deposit_minor ?? 0,
          block_insufficient_stock: v.block_insufficient_stock,
          late_grace_min: Number(v.late_grace_min),
          require_hygiene_evidence: v.require_hygiene_evidence,
          receipt_mode: v.receipt_mode,
          receipt_paper: v.receipt_paper,
          card_on_receipts: v.card_on_receipts,
        },
      },
      {
        onSuccess: async () => {
          if (v.reminder_note !== savedNote) {
            await setNote.mutateAsync(v.reminder_note).catch((e: unknown) => toast(t(`errors.${errorCode(e)}`), 'error'));
          }
          toast(t('branch.saved'));
          void reload();
        },
      },
    ),
  );

  const switchMode = () =>
    nextMode &&
    setMode.mutate(nextMode, {
      onSuccess: () => {
        toast(t('branch.modeSwitched', { mode: t(`auth.salonType.${nextMode}`) }));
        setNextMode(null);
        void reload();
      },
    });

  return (
    <Screen
      header={<HeaderBand title={t('branch.title')} subtitle={branch.name} onBack />}
      footer={<Button label={t('common.save')} onPress={submit} loading={update.isPending} testID="branch-save" />}
    >
      <View style={styles.body}>
        <View style={styles.section}>
          <SectionHeader title={t('branch.mode')} />
          <Text variant="small" color="textSecondary">
            {t('branch.modeHint')}
          </Text>
          {MODES.map((mode) => (
            <ModeCard
              key={mode}
              mode={mode}
              selected={(nextMode ?? branch.mode) === mode}
              onPress={() => setNextMode(mode === branch.mode ? null : mode)}
              testID={`branch-mode-${mode}`}
            />
          ))}
          {nextMode ? (
            <Button
              label={t('branch.switchTo', { mode: t(`auth.salonType.${nextMode}`) })}
              variant="secondary"
              loading={setMode.isPending}
              onPress={switchMode}
              testID="branch-mode-confirm"
            />
          ) : null}
          <FormError error={setMode.error} />
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('branch.details')} />
          <FormTextField control={form.control} name="name" label={t('branch.fields.name')} />
          <FormTextField control={form.control} name="address" label={t('branch.fields.address')} />
          <FormTextField control={form.control} name="phone" label={t('branch.fields.phone')} keyboardType="phone-pad" />
          <FormDaysField control={form.control} name="open_days" label={t('branch.fields.openDays')} hint={t('branch.fields.openDaysHint')} />
          <ListRow title={t('hours.usual.title')} meta={[t('hours.usual.rowHint')]} chevron onPress={() => router.push('/settings/hours')} testID="branch-hours" />
          <ListRow title={t('hours.title')} meta={[t('hours.subtitle')]} chevron onPress={() => router.push('/hours')} testID="branch-special-hours" />
        </View>

        {/* Treatment rooms, for the types that book rooms (2026-10-24). */}
        {modeConfig[branch.mode].usesRooms ? (
          <View style={styles.section}>
            <SectionHeader title={t('branch.rooms.title')} />
            <RoomsCard />
          </View>
        ) : null}

        <View style={styles.section}>
          <SectionHeader title={t('branch.country.title')} />
          <CountryCard />
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('branch.tax')} />
          {/* Tax by country (brief B7): its own screen, rates from the country's table. */}
          <ListRow
            title={t('taxSettings.title')}
            meta={[branch.vat_mode === 'on' ? t('taxSettings.registered') : t('sale.vatNotApplied'), t('taxSettings.rowHint')]}
            chevron
            onPress={() => router.push('/settings/tax')}
            testID="branch-tax"
          />
          <SellerFields control={form.control} />
          <ReceiptOptions control={form.control} />
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('googleReview.title')} />
          <GoogleReviewCard />
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('booking.owner.title')} />
          <OnlineBookingCard />
          {/* A pet branch has no Home Service until vans come; its own settings are here instead. */}
          {branch.mode === 'pets' ? (
            <ListRow title={t('pets.settings.title')} meta={[t('pets.settings.rowHint')]} chevron onPress={() => router.push('/settings/pets')} testID="branch-pets" />
          ) : (
            <ListRow title={t('homeVisits.title')} meta={[t('homeVisits.rowHint')]} chevron onPress={() => router.push('/settings/home-service')} testID="branch-home-service" />
          )}
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('branch.queue')} />
          <View style={styles.pair}>
            <View style={styles.flex}>
              <FormTextField control={form.control} name="waiting_target_min" label={t('branch.fields.waitTarget')} keyboardType="number-pad" />
            </View>
            <View style={styles.flex}>
              <FormTextField control={form.control} name="cancel_cutoff_hours" label={t('branch.fields.cutoff')} keyboardType="number-pad" />
            </View>
          </View>
          <FormMoneyField control={form.control} name="default_deposit_minor" label={t('branch.fields.deposit')} />
          <FormTextField
            control={form.control}
            name="reminder_note"
            label={t('branch.fields.reminderNote')}
            hint={t('branch.fields.reminderNoteHint')}
            multiline
            maxLength={200}
            testID="branch-reminder-note"
          />
        </View>

        <View style={styles.section}>
          <SectionHeader title={t('branch.rules')} />
          <ListRow
            title={t('controls.title')}
            meta={[t('controls.rowHint')]}
            chevron
            onPress={() => router.push('/settings/controls')}
            testID="branch-controls"
          />
          <Controller
            control={form.control}
            name="block_insufficient_stock"
            render={({ field }) => (
              <SwitchRow label={t('branch.fields.blockStock')} hint={t('branch.fields.blockStockHint')} value={field.value} onChange={field.onChange} />
            )}
          />
          <FormTextField control={form.control} name="late_grace_min" label={t('branch.fields.lateGrace')} hint={t('branch.fields.lateGraceHint')} keyboardType="number-pad" />
          <Controller
            control={form.control}
            name="require_hygiene_evidence"
            render={({ field }) => (
              <SwitchRow label={t('branch.fields.hygienePhoto')} hint={t('branch.fields.hygienePhotoHint')} value={field.value} onChange={field.onChange} testID="branch-hygiene-photo" />
            )}
          />
        </View>
        <FormError error={update.error} />

        <OpeningCashCard />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing['2xl'] },
  section: { gap: spacing.md },
  // Inputs line up even when one label takes two lines.
  pair: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  flex: { flex: 1 },
});
