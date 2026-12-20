/**
 * Small form parts the package, membership and loyalty settings share: where it is sold (All Branches or the branches
 * picked), whole numbers and percentages typed in a field (the services: catalog/ServicePicker). The customer page's
 * manual stamps and points use WholeField too.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useBranches } from '@/features/branches/api';
import { Choice, Field } from '@/features/leave/parts';
import { spacing } from '@/theme';
import { formatBps, parsePercent } from '@/lib/money';
import { CheckRow, Text, TextField } from '@/ui';

import type { Branches } from './api';
import { useReportWrong } from './catalog/useFieldErrors';
import { checkWhole, isWrong } from './catalog/wholeNumber';

export { Choice, Field };

/** "All Branches" (later ones too) or the branches picked; with one branch there is nothing to choose. */
export function BranchesField({
  businessId,
  value,
  onChange,
  testID,
}: {
  businessId: string;
  value: Branches;
  onChange: (value: Branches) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const branches = useBranches(businessId);
  const rows = branches.data ?? [];
  if (rows.length < 2) return null;
  const all = value.all_branches;
  return (
    <Field label={t('branches.title')}>
      <Choice<'all' | 'pick'>
        options={[
          { key: 'all', label: t('prepaid.common.allBranches') },
          { key: 'pick', label: t('prepaid.common.pickBranches') },
        ]}
        value={all ? 'all' : 'pick'}
        onChange={(k) => onChange({ all_branches: k === 'all', branch_ids: value.branch_ids })}
        testID={`${testID}-mode`}
      />
      {all ? null : (
        <View style={styles.list}>
          {rows.map((b) => (
            <CheckRow
              key={b.id}
              label={b.name}
              value={value.branch_ids.includes(b.id)}
              onChange={(on) =>
                onChange({
                  all_branches: false,
                  branch_ids: on
                    ? [...value.branch_ids, b.id]
                    : value.branch_ids.filter((id) => id !== b.id),
                })
              }
              testID={`${testID}-${b.name}`}
            />
          ))}
        </View>
      )}
    </Field>
  );
}

/**
 * A whole number typed in a field; empty reads as null. What is typed is never changed (Release 3.1: "0.8" used to
 * become 8): a decimal or a number outside min–max stays as typed, the field says why under it, and the value reads
 * as null, so Save stays off. `onWrong` tells a form whose field may be left empty that it holds something wrong.
 */
export function WholeField({
  label,
  hint,
  value,
  onChange,
  min = 0,
  max = 9999,
  onWrong,
  testID,
}: {
  label: string;
  hint?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  min?: number;
  max?: number;
  onWrong?: (isWrong: boolean) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value === null ? '' : String(value));
  // Follow a value set from outside (a choice that fills it in), but not the null this field sends for what it refused.
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    const now = checkWhole(text, min, max);
    if (!(value === null && now.kind !== 'ok') && value !== (now.kind === 'ok' ? now.value : null))
      setText(value === null ? '' : String(value));
  }
  const check = checkWhole(text, min, max);
  useReportWrong(isWrong(check), onWrong);
  return (
    <TextField
      label={label}
      hint={hint}
      error={
        check.kind === 'notWhole'
          ? t('common.wholeNumber', { example: String(check.example) })
          : check.kind === 'range'
            ? t('common.numberRange', { min: String(min), max: String(max) })
            : undefined
      }
      keyboardType="number-pad"
      inputMode="numeric"
      value={text}
      onChangeText={(next) => {
        setText(next);
        const c = checkWhole(next, min, max);
        onChange(c.kind === 'ok' ? c.value : null);
      }}
      testID={testID}
    />
  );
}

/** A percentage typed as 20 or 12.5, kept in basis points (12.5% = 1250); anything else is refused and said so. */
export function PercentField({
  label,
  value,
  onChange,
  onWrong,
  testID,
}: {
  label: string;
  value: number | null;
  onChange: (bps: number | null) => void;
  onWrong?: (isWrong: boolean) => void;
  testID: string;
}) {
  const { t } = useTranslation();
  const [wrong, setWrong] = useState(false);
  useReportWrong(wrong, onWrong);
  return (
    <TextField
      label={label}
      keyboardType="decimal-pad"
      inputMode="decimal"
      defaultValue={value === null ? '' : formatBps(value).replace('%', '')}
      error={wrong ? t('common.numberRange', { min: '0', max: '100' }) : undefined}
      onChangeText={(text) => {
        const bps = parsePercent(text);
        const refused = text.trim() !== '' && (bps === null || bps > 10_000);
        setWrong(refused);
        onChange(refused ? null : bps);
      }}
      end={<Text color="textSecondary">%</Text>}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
});
