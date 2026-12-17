/**
 * Small form parts the package, membership and loyalty settings share: where it is sold (All Branches or the branches
 * picked), which services, and whole numbers typed in a field.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useBranches } from '@/features/branches/api';
import { useCatalog } from '@/features/catalog/api';
import { Choice, Field } from '@/features/leave/parts';
import { spacing } from '@/theme';
import { formatBps, parsePercent } from '@/lib/money';
import { CheckRow, Text, TextField } from '@/ui';

import type { Branches } from './api';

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
                  branch_ids: on ? [...value.branch_ids, b.id] : value.branch_ids.filter((id) => id !== b.id),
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

/** The salon's active services, ticked or not. */
export function ServicesField({
  businessId,
  label,
  value,
  onChange,
  testID,
}: {
  businessId: string;
  label: string;
  value: string[];
  onChange: (ids: string[]) => void;
  testID: string;
}) {
  const services = useActiveServices(businessId);
  return (
    <Field label={label}>
      <View style={styles.list}>
        {services.map((s) => (
          <CheckRow
            key={s.id}
            label={s.name}
            value={value.includes(s.id)}
            onChange={(on) => onChange(on ? [...value, s.id] : value.filter((id) => id !== s.id))}
            testID={`${testID}-${s.name}`}
          />
        ))}
      </View>
    </Field>
  );
}

export function useActiveServices(businessId: string) {
  const catalog = useCatalog(businessId);
  return (catalog.data?.services ?? []).filter((s) => s.status === 'active');
}

/** A whole number typed in a field; empty reads as null. */
export function WholeField({
  label,
  hint,
  value,
  onChange,
  max = 9999,
  testID,
}: {
  label: string;
  hint?: string;
  value: number | null;
  onChange: (value: number | null) => void;
  max?: number;
  testID: string;
}) {
  return (
    <TextField
      label={label}
      hint={hint}
      keyboardType="number-pad"
      inputMode="numeric"
      value={value === null ? '' : String(value)}
      onChangeText={(text) => {
        const digits = text.replace(/[^0-9]/g, '');
        onChange(digits === '' ? null : Math.min(Number(digits), max));
      }}
      testID={testID}
    />
  );
}

/** A percentage typed as 20 or 12.5, kept in basis points (12.5% = 1250). */
export function PercentField({
  label,
  value,
  onChange,
  testID,
}: {
  label: string;
  value: number | null;
  onChange: (bps: number | null) => void;
  testID: string;
}) {
  return (
    <TextField
      label={label}
      keyboardType="decimal-pad"
      inputMode="decimal"
      defaultValue={value === null ? '' : formatBps(value).replace('%', '')}
      onChangeText={(text) => {
        const bps = parsePercent(text);
        onChange(bps === null || bps > 10_000 ? null : bps);
      }}
      end={<Text color="textSecondary">%</Text>}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.xs },
});
