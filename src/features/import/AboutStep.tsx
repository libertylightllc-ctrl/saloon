import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { Choice, Field } from '@/features/leave/parts';
import { spacing } from '@/theme';
import { CheckRow, Text } from '@/ui';

import { isBalance } from './balanceColumns';
import { needsTick } from './balanceRows';
import { Note } from './parts';
import type { ImportFlowState } from './useImportFlow';

/** Gift cards and packages: what Saloqo can't see in the file and asks once for all of it. */
export function AboutStep({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  const { branch } = useWorkspace();
  const { asked, options: o, setOption } = flow.balance;
  if (!isBalance(flow.kind) || flow.kind === 'stock') return null;
  const kind = flow.kind;
  const yesNo = [{ key: 'yes', label: t('help.yes') }, { key: 'no', label: t('help.no') }] as const;
  const said = (v: boolean | undefined) => (v === undefined ? undefined : v ? 'yes' : 'no') as 'yes';
  return (
    <View style={styles.body}>
      {asked.includes('names') ? (
        <Field label={t('bring.about.names')} hint={t('bring.about.namesHint')}>
          <Choice options={(['holder', 'buyer'] as const).map((key) => ({ key, label: t(`bring.about.${key}`) }))} value={o.names ?? 'holder'} onChange={(names) => setOption({ names })} testID="import-names" />
        </Field>
      ) : null}
      {asked.includes('tax') ? (
        <View style={styles.section}>
          <Field label={t(`bring.about.tax.${kind}`)} hint={t(`bring.about.taxHint.${kind}`)}>
            <Choice options={yesNo} value={said(o.tax_charged)} onChange={(v) => setOption({ tax_charged: (v as string) === 'yes' })} testID="import-tax" />
          </Field>
          {needsTick(kind, o) ? (
            <>
              <Note testID="import-tax-warning">{t(`bring.about.taxWarning.${kind}`)}</Note>
              <CheckRow label={t('bring.about.checked')} value={Boolean(o.tax_checked)} onChange={(tax_checked) => setOption({ tax_checked })} testID="import-tax-checked" />
            </>
          ) : null}
        </View>
      ) : null}
      {asked.includes('with_tax') ? (
        <Field label={t('bring.about.withTax')} hint={t('bring.about.withTaxHint')}>
          <Choice options={yesNo} value={said(o.with_tax)} onChange={(v) => setOption({ with_tax: (v as string) === 'yes' })} testID="import-with-tax" />
        </Field>
      ) : null}
      {asked.includes('branches') ? (
        <Field label={t('bring.about.where')}>
          <Choice
            options={[{ key: 'all', label: t('prepaid.common.allBranches') }, { key: 'one', label: t('bring.about.onlyHere', { branch: branch.name }) }]}
            value={o.all_branches === false ? 'one' : 'all'}
            onChange={(v) => setOption({ all_branches: v === 'all' })}
            testID="import-where"
          />
        </Field>
      ) : null}
      <Text variant="small" color="textSecondary">
        {t('bring.about.hint')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing.xl }, section: { gap: spacing.md } });
