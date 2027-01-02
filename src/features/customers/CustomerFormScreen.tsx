import { zodResolver } from '@hookform/resolvers/zod';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { z } from 'zod';

import { useWorkspace } from '@/features/auth/session';
import { phoneOk, phoneToSave } from '@/lib/phone';
import { spacing, useThemeMode } from '@/theme';
import {
  Button,
  Chip,
  FormError,
  FormTextField,
  HeaderBand,
  QueryState,
  Screen,
  SwitchRow,
  Text,
  useToast,
  useCheckFields,
  useGoBack,
} from '@/ui';

import { useCustomer, useSaveCustomer } from './api';
import { useOffersDay } from './offers';
import { birthdayDate, birthdayText, EMPTY_BIRTHDAY, tagsOf, tagsOk } from './birthday';
import { BirthdayField } from './BirthdayField';
import { phoneVerdict, usePhoneOwners, type PhoneOwner } from './phoneCheck';
import { PhoneTaken } from './PhoneTaken';

/** The number is checked for the salon's country (F1). */
const schemaFor = (country: string, avoidMax = 300) =>
  z.object({
    name: z.string().trim().min(1, 'validation.required').max(80),
    phone: z
      .string()
      .trim()
      .refine((v) => phoneOk(v, country), 'validation.phone'),
    preferences: z.string().trim().max(200),
    notes: z.string().trim().max(500),
    email: z.string().trim().max(254).refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'validation.email'),
    birthday: z.object({ day: z.string(), month: z.string() }).refine((v) => birthdayDate(v) !== undefined, 'validation.birthday'),
    avoid: z.string().trim().max(avoidMax),
    tags: z.string().refine((v) => tagsOk(tagsOf(v)), 'validation.tags'),
    risk_flags: z.array(z.string()),
    marketing_opt_in: z.boolean(),
  });
type Values = z.infer<ReturnType<typeof schemaFor>>;
/** "Ask Which Products To Avoid" is not for salons in Qatar. Hair colour's patch test has no place at a pet salon. One already set can still be taken off. */
const RISKS = ['ask_products', 'patch_test'] as const;

export function CustomerFormScreen() {
  const { t } = useTranslation();
  const { mode } = useThemeMode();
  const router = useRouter();
  const goBack = useGoBack();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { business } = useWorkspace();
  const avoids = business.country_code !== 'QA';
  const offersDay = useOffersDay();
  const existing = useCustomer(business.id, id);
  const save = useSaveCustomer(business.id);
  const form = useForm<Values>({
    // 300 letters for typing; a text that two joined customers brought together may stay longer.
    resolver: zodResolver(schemaFor(business.country_code, Math.max(300, existing.data?.customer?.avoid_products?.length ?? 0))),
    defaultValues: {
      name: '',
      phone: '',
      preferences: '',
      notes: '',
      email: '',
      birthday: EMPTY_BIRTHDAY,
      avoid: '',
      tags: '',
      risk_flags: [],
      marketing_opt_in: false,
    },
  });

  const loaded = existing.data?.customer;
  useEffect(() => {
    if (loaded) {
      form.reset({
        name: loaded.name,
        phone: loaded.phone ?? '',
        preferences: loaded.preferences ?? '',
        notes: loaded.notes ?? '',
        email: loaded.email ?? '',
        birthday: birthdayText(loaded.birthday),
        avoid: loaded.avoid_products ?? '',
        tags: (loaded.tags ?? []).join(', '),
        // The old alert "Allergy" is the same question now.
        risk_flags: [...new Set(loaded.risk_flags.map((f) => (f === 'allergy' ? 'ask_products' : f)))],
        marketing_opt_in: loaded.marketing_opt_in,
      });
    }
  }, [loaded, form]);

  // H 28: someone else has this phone? Ask while it is typed and again on Save; Save Anyway is a family phone.
  const phone = useWatch({ control: form.control, name: 'phone' });
  const owners = usePhoneOwners({ phone, saved: loaded?.phone, except: id });
  const [allowed, setAllowed] = useState<string | null>(null);
  const [asked, setAsked] = useState<{ key: string; owners: PhoneOwner[] } | null>(null);
  const [checking, setChecking] = useState(false);
  const shown =
    owners.key && owners.key !== allowed
      ? owners.owners.length
        ? owners.owners
        : asked?.key === owners.key
          ? asked.owners
          : []
      : [];

  const write = (v: Values) =>
    save.mutate(
      {
        id,
        name: v.name,
        phone: phoneToSave(v.phone, business.country_code),
        preferences: v.preferences || null,
        notes: v.notes || null,
        email: v.email || null,
        birthday: birthdayDate(v.birthday) ?? null,
        // The product, not the reason. Not kept for salons in Qatar.
        ...(avoids ? { avoid_products: v.avoid || null } : {}),
        tags: tagsOf(v.tags),
        // Written: nobody has to ask any more. An old alert keeps its own name while its old note is still there.
        risk_flags: v.risk_flags.flatMap((f) => (f !== 'ask_products' ? [f] : loaded?.risk_flags.includes('allergy') ? (loaded.allergies || !v.avoid ? ['allergy'] : []) : v.avoid ? [] : [f])),
        // Once the day of a yes is kept, it is said on the customer's page.
        ...(offersDay && id ? {} : { marketing_opt_in: v.marketing_opt_in }),
      },
      {
        onSuccess: (saved) => {
          toast(t('customers.saved', { context: mode }));
          if (id) goBack();
          else router.replace({ pathname: '/customers/[id]', params: { id: saved.id } });
        },
      },
    );

  const checkFields = useCheckFields();
  const submitWith = (allowedKey: string | null) =>
    form.handleSubmit(async (v) => {
      setChecking(true);
      try {
        const found = await owners.check();
        if (phoneVerdict(found, owners.key, allowedKey) === 'ask') {
          setAsked({ key: owners.key!, owners: found });
          return;
        }
      } catch {
        // The question could not be asked (offline): saving says itself what is wrong.
      } finally {
        setChecking(false);
      }
      write(v);
    }, checkFields);
  const submit = submitWith(allowed);
  const saveAnyway = () => {
    setAllowed(owners.key);
    void submitWith(owners.key)();
  };

  const body = (
    <View style={styles.body}>
      <FormTextField
        control={form.control}
        name="name"
        label={t('customers.fields.name')}
        autoComplete="name"
      />
      <FormTextField
        control={form.control}
        name="phone"
        label={t('customers.fields.phone')}
        keyboardType="phone-pad"
      />
      <PhoneTaken
        owners={shown}
        onOpen={(o) => router.push({ pathname: '/customers/[id]', params: { id: o.id } })}
        onSaveAnyway={saveAnyway}
        saving={save.isPending || checking}
      />
      <FormTextField control={form.control} name="email" label={t('customers.fields.email')} keyboardType="email-address" autoCapitalize="none" autoComplete="off" />
      <BirthdayField control={form.control} />
      {avoids ? <FormTextField control={form.control} name="avoid" multiline={(loaded?.avoid_products?.length ?? 0) > 40} label={t('customers.fields.avoid')} hint={t('customers.fields.avoidHint')} /> : null}
      <FormTextField control={form.control} name="tags" label={t('customers.fields.tags')} hint={t('customers.fields.tagsHint', { context: mode })} />
      <FormTextField
        control={form.control}
        name="preferences"
        label={t('customers.fields.preferences')}
      />
      <FormTextField
        control={form.control}
        name="notes"
        label={t('customers.fields.notes')}
        hint={t('customers.fields.notesHint')}
        multiline
      />
      <Controller
        control={form.control}
        name="risk_flags"
        render={({ field }) => (
          <View style={styles.section}>
            <Text variant="bodyStrong">{t('customers.fields.risk')}</Text>
            <View style={styles.wrap}>
              {RISKS.filter((flag) => (flag === 'patch_test' ? mode !== 'pets' : avoids) || field.value.includes(flag)).map((flag) => {
                const on = field.value.includes(flag);
                return (
                  <Chip
                    key={flag}
                    label={t(`customers.risk.${flag}`)}
                    selected={on}
                    onPress={() =>
                      field.onChange(
                        on ? field.value.filter((f) => f !== flag) : [...field.value, flag],
                      )
                    }
                    testID={`risk-${flag}`}
                  />
                );
              })}
            </View>
          </View>
        )}
      />
      {offersDay && id ? null : (
        <Controller
          control={form.control}
          name="marketing_opt_in"
          render={({ field }) => (
            <SwitchRow
              label={t('customers.fields.marketing')}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
      )}
      <FormError error={save.error} />
    </View>
  );

  return (
    <Screen
      header={<HeaderBand title={t(id ? 'customers.editTitle' : 'customers.newTitle', { context: mode })} onBack />}
      footer={
        <Button
          label={t('common.save')}
          onPress={submit}
          loading={save.isPending || checking}
          testID="customer-save"
        />
      }
    >
      {id ? <QueryState query={existing}>{() => body}</QueryState> : body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  section: { gap: spacing.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
