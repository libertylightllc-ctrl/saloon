import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { brand } from '@/config/brand';
import { COMPANY_FIELDS, useAdminCompany, useSetCompany, type CompanyDetails } from '@/features/company/api';
import type { BusinessDate } from '@/lib/dates';
import { spacing } from '@/theme';
import { Button, Card, DateField, FormError, QueryState, Text, TextField, useToast } from '@/ui';

import { numberOk } from './ContactCard';

type Field = (typeof COMPANY_FIELDS)[number];
type Values = Record<Field, string>;

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const emailOk = (v: string) => v.trim() === '' || EMAIL.test(v.trim());
export const trnOk = (v: string) => v.replace(/[\s-]/g, '') === '' || /^\d{15}$/.test(v.replace(/[\s-]/g, ''));

/** The text boxes, in the form's order (the licence date is a calendar field after the licence number). */
const TEXT: { key: Exclude<Field, 'licence_expires_on'>; max: number; rtl?: boolean; multiline?: boolean }[] = [
  { key: 'company_name', max: 120 },
  { key: 'company_name_ar', max: 120, rtl: true },
  { key: 'company_type', max: 120 },
  { key: 'company_authority', max: 120 },
  { key: 'licence_number', max: 40 },
  { key: 'company_address', max: 300, multiline: true },
  { key: 'company_address_ar', max: 300, multiline: true, rtl: true },
  { key: 'company_trn', max: 20 },
  { key: 'support_email', max: 200 },
  { key: 'support_phone', max: 20 },
  { key: 'support_hours', max: 120 },
];

/**
 * Company (still-open brief of 29 Nov 2026, Part 1.1): the company behind Saloqo, as on its licence. Its lines show on
 * the website footer, the terms and privacy policy, the app's emails, More and Help & support (each hidden while its
 * field is empty). Platform owners only; each save shows in Changes, with the reason when one is given.
 */
export function CompanyCard() {
  const company = useAdminCompany();
  return <QueryState query={company}>{(c) => <CompanyForm c={c} />}</QueryState>;
}

function CompanyForm({ c }: { c: CompanyDetails }) {
  const { t } = useTranslation();
  const toast = useToast();
  const set = useSetCompany();
  const [values, setValues] = useState<Values>(() =>
    Object.fromEntries(COMPANY_FIELDS.map((k) => [k, (c[k] as string | null) ?? ''])) as Values,
  );
  const [reason, setReason] = useState('');
  const change = (k: Field) => (v: string) => setValues((prev) => ({ ...prev, [k]: v }));
  const wrong: Partial<Record<Field, string>> = {
    ...(emailOk(values.support_email) ? {} : { support_email: t('console.company.wrong.email') }),
    ...(numberOk(values.support_phone) ? {} : { support_phone: t('console.company.wrong.phone') }),
    ...(trnOk(values.company_trn) ? {} : { company_trn: t('console.company.wrong.trn') }),
  };
  const field = ({ key, max, rtl, multiline }: (typeof TEXT)[number]) => (
    <TextField
      key={key}
      label={t(`console.company.field.${key}`)}
      hint={t(`console.company.hint.${key}`, { defaultValue: '', hello: brand.supportEmail }) || undefined}
      error={wrong[key]}
      value={values[key]}
      onChangeText={change(key)}
      maxLength={max}
      multiline={multiline}
      autoCapitalize={key === 'support_email' ? 'none' : undefined}
      keyboardType={key === 'support_email' ? 'email-address' : key === 'support_phone' ? 'phone-pad' : undefined}
      style={rtl ? styles.rtl : undefined}
      testID={`console-company-${key}`}
    />
  );

  return (
    <Card variant="outlined" style={styles.card} testID="console-company">
      <Text variant="h4">{t('console.company.title')}</Text>
      <Text variant="small" color="textSecondary">
        {t('console.company.hint.card', { app: brand.appName })}
      </Text>
      {TEXT.slice(0, 5).map(field)}
      <DateField
        label={t('console.company.field.licence_expires_on')}
        hint={t('console.company.hint.licence_expires_on')}
        value={values.licence_expires_on as BusinessDate | ''}
        onChange={change('licence_expires_on')}
        clearable
        testID="console-company-licence_expires_on"
      />
      {TEXT.slice(5).map(field)}
      <View style={styles.save}>
        <TextField
          label={t('console.company.reason')}
          value={reason}
          onChangeText={setReason}
          maxLength={300}
          testID="console-company-reason"
        />
        <FormError error={set.error} />
        <Button
          label={t('common.save')}
          disabled={Object.keys(wrong).length > 0}
          loading={set.isPending}
          onPress={() =>
            set.mutate(
              { details: values, reason },
              {
                onSuccess: () => {
                  setReason('');
                  toast(t('console.company.saved'));
                },
              },
            )
          }
          testID="console-company-save"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  save: { gap: spacing.sm },
  rtl: { writingDirection: 'rtl', textAlign: 'right' },
});
