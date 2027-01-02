import { useRouter } from 'expo-router';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Controller, useForm, useWatch, type FieldPath } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { useSalonType } from '@/features/auth/salonType';
import { useSession } from '@/features/auth/session';
import { FIRST_HOURS, firstWeek } from '@/features/hours/firstHours';
import { RangesField } from '@/features/hours/RangesField';
import { toRanges, type MinuteRange } from '@/features/hours/time';
import { useIsPlatformAdmin } from '@/features/plan/api';
import { asksSecondTaxId } from '@/features/tax/documents';
import { SetupTaxFields, usRateValid } from '@/features/tax/SetupTaxFields';
import { useTaxData } from '@/features/tax/useTaxData';
import { composePhone, phoneValueValid, startPhone } from '@/features/auth/PhoneField';
import { taxShape, useTaxWords } from '@/features/tax/taxForm';
import { isUae } from '@/lib/countries';
import { parseTaxRate, setActiveCurrency } from '@/lib/money';
import { phoneOk, phoneToSave } from '@/lib/phone';
import { asJson, supabase } from '@/lib/supabase';
import { MODES, semantic, spacing } from '@/theme';
import {
  Button,
  FormDaysField,
  FormError,
  FormMoneyField,
  FormTextField,
  HeaderBand,
  ProgressDashes,
  Screen,
  SwitchRow,
  Text,
  useCheckFields,
} from '@/ui';

import { CountryStep, startingCountry } from './CountryStep';
import { SetupContact, useHasContact } from './SetupContact';
import { ModeCard } from './ModeCard';
import { SetupPrice } from './SetupPrice';
import { starterNamesFor } from './starterNames';

/** "Asia/Dubai", "America/Argentina/Buenos_Aires", "UTC"; the server checks it is a real one. */
const ZONE = /^(UTC|[A-Za-z_]+(\/[A-Za-z0-9_+-]+)+)$/;

/** The branch number is checked for the country picked (F1), so the schema follows it. */
const schemaFor = (country: string, needsRegion: boolean) =>
  z
    .object({
      businessName: z.string().trim().min(2, 'validation.name'),
      ownerName: z.string().trim().min(2, 'validation.name'),
      country: z.string().regex(/^[A-Z]{2}$/),
      currency: z.string().regex(/^[A-Z]{3}$/, 'validation.required'),
      timezone: z.string().trim().regex(ZONE, 'validation.timezone'),
      mode: z.enum(MODES, { message: 'setup.chooseType' }),
      branchName: z.string().trim().max(80),
      address: z.string().trim().max(160),
      phone: z.string().trim().refine((v) => phoneOk(v, country), 'validation.phone'),
      days: z.array(z.number()).min(1, 'validation.days'),
      // One set of hours for every open day; the field itself says when they do not fit in a day.
      hours: z.custom<MinuteRange[]>((v) => toRanges(v as MinuteRange[]) !== null),
      vat: z.enum(['off', 'on']),
      ...taxShape,
      tax_id_2: z.string().trim().max(40),
      us_combined_rate: z.string().refine(usRateValid, 'validation.usRate'),
      us_services_taxed: z.boolean(),
      openingCash: z.number().int().min(0).nullable(),
      ownerPhone: z.object({ dial: z.string(), number: z.string() }).refine(phoneValueValid, 'validation.mobile'),
      whatsappOk: z.boolean(),
    })
    // Tax by country (brief B7): a tax number in an unusual format saves with a warning; where the tax depends on the
    // province or state, one must be picked.
    .superRefine((v, ctx) => {
      if (v.vat === 'on' && needsRegion && !v.tax_region) {
        ctx.addIssue({ code: 'custom', path: ['tax_region'], message: v.country === 'CA' ? 'validation.province' : 'validation.state' });
      }
    });

type Values = z.infer<ReturnType<typeof schemaFor>>;

// The salon type comes first (owner's fix list C3): it sets the look of everything after it.
const STEPS: { key: 'business' | 'country' | 'mode' | 'branch' | 'tax'; fields: FieldPath<Values>[] }[] = [
  { key: 'mode', fields: ['mode'] },
  { key: 'business', fields: ['businessName', 'ownerName', 'ownerPhone'] },
  { key: 'country', fields: ['country', 'currency', 'timezone'] },
  { key: 'branch', fields: ['branchName', 'address', 'phone', 'days', 'hours'] },
  {
    key: 'tax',
    fields: ['vat', 'tax_region', 'trn', 'tax_id_2', 'us_combined_rate', 'us_services_taxed', 'openingCash'],
  },
];


export function SetupWizard() {
  const { t, i18n } = useTranslation();
  const { session, reload, signOut } = useSession();
  const router = useRouter();
  const platformAdmin = useIsPlatformAdmin();
  const { salonType, setSalonType } = useSalonType();
  const [step, setStep] = useState(0);
  // Email sign-up stores display_name; Google gives full_name / name.
  const meta = session?.user.user_metadata ?? {};
  const suggestedName = String(meta.display_name ?? meta.full_name ?? meta.name ?? '');
  // The country where the phone is, with its currency, time zone and sales tax; the owner can pick another.
  const [where] = useState(() => startingCountry());

  // The country's tax data (province or state needed? tax number labels), read as the country changes.
  const needsRegion = useRef(false);
  const form = useForm<Values>({
    resolver: (values, context, options) => zodResolver(schemaFor(values.country, needsRegion.current))(values, context, options),
    defaultValues: {
      businessName: '',
      ownerName: suggestedName,
      ...where,
      // The type picked on the home page; none picked, none chosen for the owner.
      mode: salonType ?? undefined,
      branchName: '',
      address: '',
      phone: '',
      days: [0, 1, 2, 3, 4, 5, 6],
      hours: FIRST_HOURS,
      vat: 'off',
      trn: '',
      tax2_on: false,
      tax2_name: '',
      tax2_rate: '',
      tax_region: '',
      tax_id_2: '',
      us_combined_rate: '',
      us_services_taxed: false,
      openingCash: null,
      ownerPhone: startPhone(),
      whatsappOk: false,
    },
  });
  const hasContact = useHasContact(session?.user.id);
  useEffect(() => setActiveCurrency(where.currency), [where.currency]);

  const create = useMutation({
    mutationFn: async (v: Values) => {
      const { error } = await supabase.rpc('create_business', {
        p: asJson({
          business_name: v.businessName,
          owner_name: v.ownerName,
          mode: v.mode,
          branch_name: v.branchName || v.businessName,
          address: v.address,
          phone: phoneToSave(v.phone, v.country),
          opening_hours: { days: v.days },
          // Its usual hours: what staff bookings, the booking page and the calendar all read (owner, 25 Dec 2026).
          ...firstWeek(v.days, v.hours),
          country_code: v.country,
          currency: v.currency,
          timezone: v.timezone,
          vat_mode: v.vat,
          tax_name: v.tax_name,
          tax_rate_bps: parseTaxRate(v.tax_rate),
          tax_inclusive: v.tax_inclusive,
          tax_id_label: isUae(v.country) ? 'TRN' : v.tax_id_label,
          ...(v.vat === 'on' ? { tax_region: v.tax_region || null, tax_id_2: asksSecondTaxId(v.country, v.tax_region) ? v.tax_id_2 || null : null } : {}),
          ...(v.country === 'US' ? { us_combined_rate: v.us_combined_rate.trim(), us_services_taxed: v.us_services_taxed } : {}),
          trn: v.vat === 'on' ? v.trn.trim() || null : null,
          opening_cash_minor: v.openingCash ?? 0,
          // The starter services, categories, stock and rooms in the language the owner set the salon up in (Batch 2,
          // item 8); written once, then they are the salon's own names.
          starter_names: starterNamesFor(i18n.language) ?? null,
        }),
      });
      if (error) throw error;
      // The owner's number, when given here (optional: a failure does not stop the salon being set up).
      const ownerPhone = composePhone(v.ownerPhone);
      if (ownerPhone) await supabase.rpc('save_owner_contact', { p_phone: ownerPhone, p_whatsapp_ok: v.whatsappOk });
    },
    onSuccess: () => reload(),
  });

  const current = STEPS[step]!;
  const last = step === STEPS.length - 1;
  const checkFields = useCheckFields();
  const next = async () => {
    if (!(await form.trigger(current.fields))) return checkFields();
    if (last) form.handleSubmit((v) => create.mutate(v), checkFields)();
    else setStep(step + 1);
  };
  const vat = useWatch({ control: form.control, name: 'vat' });
  const country = useWatch({ control: form.control, name: 'country' });
  // A new country brings its own tax: a second tax and a province picked for the last one go.
  useEffect(() => {
    for (const [k, v] of [['tax2_on', false], ['tax2_name', ''], ['tax2_rate', ''], ['tax_region', '']] as const) form.setValue(k, v);
  }, [country, form]);
  const words = useTaxWords(form.control);
  const taxData = useTaxData(country);
  const profileNeedsRegion = Boolean(taxData.data?.profile?.needs_region);
  useEffect(() => {
    needsRegion.current = profileNeedsRegion;
  }, [profileNeedsRegion]);
  const supported = Boolean(taxData.data?.profile && taxData.data.profile.support_level !== 'not_yet');

  return (
    <Screen
      background="gradient"
      header={
        <HeaderBand
          title={t('setup.title')}
          subtitle={t(`setup.steps.${current.key}.subtitle`)}
          onBack={step > 0 ? () => setStep(step - 1) : () => void signOut()}
        >
          <View style={styles.dashes}>
            <ProgressDashes total={STEPS.length} current={step} onHeader />
          </View>
        </HeaderBand>
      }
      footer={
        <Button
          label={last ? t('setup.create') : t('setup.next')}
          onPress={next}
          loading={create.isPending}
          testID="setup-next"
        />
      }
    >
      <View style={styles.body}>
        {/* A platform owner needs no salon of their own: the console is one tap away. */}
        {platformAdmin.data && step === 0 ? (
          <Button label={t('console.open')} icon="building" variant="secondary" onPress={() => router.push('/console')} testID="setup-console" />
        ) : null}
        <Text variant="h2">{t(`setup.steps.${current.key}.title`)}</Text>

        {current.key === 'business' ? (
          <>
            <FormTextField control={form.control} name="businessName" label={t('setup.fields.businessName')} />
            <FormTextField control={form.control} name="ownerName" label={t('auth.fields.yourName')} />
            {hasContact.data === false ? <SetupContact control={form.control} /> : null}
          </>
        ) : null}

        {current.key === 'country' ? (
          <>
            <CountryStep control={form.control} setValue={form.setValue} />
            <SetupPrice country={country} />
          </>
        ) : null}

        {current.key === 'mode' ? (
          <Controller
            control={form.control}
            name="mode"
            render={({ field, fieldState }) => (
              <View style={styles.modes}>
                {MODES.map((mode) => (
                  <ModeCard
                    key={mode}
                    mode={mode}
                    testID={`setup-mode-${mode}`}
                    selected={field.value === mode}
                    onPress={() => {
                      field.onChange(mode);
                      form.clearErrors('mode');
                      setSalonType(mode); // the wizard re-themes live
                    }}
                  />
                ))}
                {fieldState.error ? (
                  <Text variant="small" style={{ color: semantic.error.hover }} accessibilityLiveRegion="polite" testID="setup-mode-error">
                    {t('setup.chooseType')}
                  </Text>
                ) : null}
              </View>
            )}
          />
        ) : null}

        {current.key === 'branch' ? (
          <>
            <FormTextField
              control={form.control}
              name="branchName"
              label={t('setup.fields.branchName')}
              hint={t('setup.fields.branchNameHint')}
            />
            <FormTextField control={form.control} name="address" label={t('setup.fields.address')} />
            <FormTextField control={form.control} name="phone" label={t('setup.fields.phone')} keyboardType="phone-pad" />
            <FormDaysField control={form.control} name="days" label={t('setup.fields.days')} />
            <Controller
              control={form.control}
              name="hours"
              render={({ field }) => <RangesField label={t('setup.fields.hours')} value={field.value} onChange={field.onChange} testID="setup-hours" />}
            />
            <Text variant="small" color="textSecondary">
              {t('setup.fields.hoursHint')}
            </Text>
          </>
        ) : null}

        {current.key === 'tax' ? (
          <>
            <Controller
              control={form.control}
              name="vat"
              render={({ field }) => (
                <SwitchRow
                  label={t('setup.tax.on', words)}
                  hint={t(field.value === 'on' ? 'setup.tax.onDetail' : 'setup.tax.offDetail', words)}
                  value={field.value === 'on'}
                  onChange={(on) => field.onChange(on ? 'on' : 'off')}
                  testID="setup-vat"
                />
              )}
            />
            {taxData.data && (vat === 'on' || !supported) ? <SetupTaxFields control={form.control} data={taxData.data} /> : null}
            <FormMoneyField
              control={form.control}
              name="openingCash"
              label={t('setup.fields.openingCash')}
              hint={t('setup.fields.openingCashHint')}
            />
            <FormError error={create.error} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  dashes: { alignItems: 'center' },
  modes: { gap: spacing.md },
});
