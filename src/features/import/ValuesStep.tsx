import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import type { CurrencyCode } from '@/lib/money';
import { spacing } from '@/theme';
import { Button, Card, MoneyInput, SectionHeader, Text } from '@/ui';

import type { ImportFlowState } from './useImportFlow';

const FIRST = 20;

/** Products without a cost in the file: typed here, or 0 when the owner says so. */
export function MissingCosts({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  const { noCosts, costs, setCost, noCost } = flow.balance;
  const [shown, setShown] = useState(FIRST);
  if (!noCosts.length) return null;
  const open = noCosts.filter((c) => costs[c.key] === undefined).length;
  return (
    <View style={styles.list} testID="import-costs">
      <SectionHeader title={`${t('bring.values.costs')} (${noCosts.length})`} />
      <Text color="textSecondary">{t('bring.values.costsHint')}</Text>
      {open ? <Button label={t('bring.values.zero', { n: open })} variant="secondary" size="md" onPress={noCost} testID="import-costs-zero" /> : null}
      {noCosts.slice(0, shown).map((c, i) => (
        <MoneyInput key={c.key} label={c.name} value={costs[c.key] ?? null} currency={flow.lists.currency as CurrencyCode} onChange={(v) => setCost(c.key, v)} testID={`import-cost-${i}`} />
      ))}
      {noCosts.length > shown ? <Button label={t('bring.preview.more', { n: noCosts.length - shown })} variant="ghost" size="md" onPress={() => setShown((n) => n + 50)} /> : null}
    </View>
  );
}

/** What one visit is worth, once for each package: the service's price without tax is filled in. */
export function VisitValues({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  const { worth, visits, setVisit } = flow.balance;
  const [shown, setShown] = useState(FIRST);
  if (!worth.length) return null;
  return (
    <View style={styles.list} testID="import-visit-values">
      <SectionHeader title={t('bring.values.visits')} />
      <Text color="textSecondary">{t('bring.values.visitsHint')}</Text>
      {worth.slice(0, shown).map((w, i) => {
        const value = w.key in visits ? visits[w.key]! : w.suggested;
        return (
          <Card key={w.key} variant="outlined" style={styles.card}>
            <MoneyInput
              label={w.name === w.service ? w.name : `${w.name} · ${w.service}`}
              hint={t('bring.values.inFile', { n: w.visits })}
              value={value}
              currency={flow.lists.currency as CurrencyCode}
              onChange={(v) => setVisit(w.key, v)}
              testID={`import-visit-${i}`}
            />
            {value === 0 ? (
              <Text variant="small" testID={`import-visit-zero-${i}`}>
                {t('bring.values.visitZero')}
              </Text>
            ) : null}
          </Card>
        );
      })}
      {worth.length > shown ? <Button label={t('bring.preview.more', { n: worth.length - shown })} variant="ghost" size="md" onPress={() => setShown((n) => n + 50)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({ list: { gap: spacing.md }, card: { gap: spacing.sm } });
