/**
 * A full tax invoice for a sale (brief B6): the customer's details the country asks for (name, address, tax number,
 * Indian state, contact, payment terms), then the invoice is issued as a new version and printed. Amounts never change.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { BottomSheet, Button, FormError, Text, TextField } from '@/ui';

import { useTaxData } from './useTaxData';
import { useIssueTaxInvoice, type TaxInvoiceInput } from './useTaxDocs';

type Field = Exclude<keyof TaxInvoiceInput, 'sale_id'>;
const ALL: Field[] = ['customer_name', 'customer_address', 'customer_tax_id', 'customer_state', 'customer_contact', 'payment_terms'];

/** The fields the country asks for ("customer_name_or_abn" → name and tax number); name always first. */
export function invoiceFields(asks: readonly string[] | null | undefined): Field[] {
  const wanted = new Set<string>(['customer_name']);
  for (const a of asks ?? []) {
    if (a === 'customer_name_or_abn') wanted.add('customer_tax_id');
    else wanted.add(a);
  }
  return ALL.filter((f) => wanted.has(f));
}

export function TaxInvoiceSheet({
  saleId,
  customerName,
  open,
  onClose,
}: {
  saleId: string;
  customerName?: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { business } = useWorkspace();
  const data = useTaxData(business.country_code);
  const issue = useIssueTaxInvoice();
  const fields = invoiceFields(data.data?.profile?.thresholds?.asks);
  const [values, setValues] = useState<Partial<Record<Field, string>>>({ customer_name: customerName ?? '' });
  const valid = (values.customer_name ?? '').trim().length > 0;
  return (
    <BottomSheet open={open} onClose={onClose} title={t('taxInvoice.title')}>
      <Text variant="small" color="textSecondary">
        {t('taxInvoice.hint')}
      </Text>
      {fields.map((f) => (
        <TextField
          key={f}
          label={t(`taxInvoice.fields.${f}`)}
          value={values[f] ?? ''}
          onChangeText={(v) => setValues((all) => ({ ...all, [f]: v }))}
          multiline={f === 'customer_address'}
          maxLength={f === 'customer_address' ? 300 : 120}
          testID={`tax-invoice-${f}`}
        />
      ))}
      <FormError error={issue.error} />
      <Button
        label={t('taxInvoice.issue')}
        icon="fileText"
        disabled={!valid}
        loading={issue.isPending}
        onPress={() =>
          issue.mutate(
            {
              sale_id: saleId,
              customer_name: (values.customer_name ?? '').trim(),
              ...Object.fromEntries(
                fields.filter((f) => f !== 'customer_name' && (values[f] ?? '').trim()).map((f) => [f, values[f]!.trim()]),
              ),
            },
            { onSuccess: onClose },
          )
        }
        testID="tax-invoice-issue"
      />
    </BottomSheet>
  );
}
