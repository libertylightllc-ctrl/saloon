/**
 * An address in the way its country writes it, a note for the stylist (gate, floor, parking) and, when a map is of use,
 * the pin. Used by staff booking a visit, on the customer's page, and by customers on the booking page.
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/theme';
import { TextField } from '@/ui';

import {
  addressFormat,
  cleanLines,
  missingFields,
  type AddressLines,
  type FormatField,
} from './address';
import type { AddressInput } from './api';
import type { Pin } from './geo';

export interface AddressDraft {
  lines: AddressLines;
  note: string;
  pin: Pin | null;
}
export const EMPTY_ADDRESS: AddressDraft = { lines: {}, note: '', pin: null };

export const draftReady = (country: string, draft: AddressDraft) =>
  missingFields(country, draft.lines).length === 0;

/** The draft as the database takes it. */
export const draftInput = (country: string, draft: AddressDraft): AddressInput => ({
  country_code: country,
  lines: cleanLines(country, draft.lines),
  note: draft.note.trim() || null,
  lat: draft.pin?.lat ?? null,
  lng: draft.pin?.lng ?? null,
});

/** Fields marked `half` share a row with the next one. */
export function formatRows(country: string): FormatField[][] {
  const rows: FormatField[][] = [];
  for (const field of addressFormat(country)) {
    const last = rows[rows.length - 1];
    if (field.half && last?.length === 1 && last[0]!.half) last.push(field);
    else rows.push([field]);
  }
  return rows;
}

export function AddressForm({
  country,
  value,
  onChange,
  showMissing,
  children,
  testID = 'address',
}: {
  country: string;
  value: AddressDraft;
  onChange: (value: AddressDraft) => void;
  /** Says which needed fields are still empty (after a try to go on). */
  showMissing?: boolean;
  /** The map, between the address and the note. */
  children?: ReactNode;
  testID?: string;
}) {
  const { t } = useTranslation();
  const missing = showMissing ? missingFields(country, value.lines) : [];
  return (
    <View style={styles.stack} testID={testID}>
      {formatRows(country).map((row) => (
        <View key={row[0]!.name} style={styles.row}>
          {row.map((field) => (
            <View key={field.name} style={styles.flex}>
              <TextField
                label={
                  field.required
                    ? t(`homeVisits.fields.${field.label}`)
                    : t('homeVisits.fields.optional', {
                        field: t(`homeVisits.fields.${field.label}`),
                      })
                }
                value={value.lines[field.name] ?? ''}
                onChangeText={(text) =>
                  onChange({ ...value, lines: { ...value.lines, [field.name]: text } })
                }
                maxLength={120}
                keyboardType={field.digits ? 'numbers-and-punctuation' : undefined}
                error={missing.includes(field.name) ? t('validation.required') : undefined}
                testID={`${testID}-${field.name}`}
              />
            </View>
          ))}
        </View>
      ))}
      {children}
      <TextField
        label={t('homeVisits.fields.note')}
        hint={t('homeVisits.fields.noteHint')}
        value={value.note}
        onChangeText={(note) => onChange({ ...value, note })}
        maxLength={300}
        multiline
        testID={`${testID}-note`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  // Inputs line up even when one label takes two lines.
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.md },
  flex: { flex: 1 },
});
