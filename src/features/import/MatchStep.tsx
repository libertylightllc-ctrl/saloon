import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Choice, Field as Labelled } from '@/features/leave/parts';
import { useTerms } from '@/features/mode/useTerms';
import type { BusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Card, CheckRow, DateField, ListRow, SectionHeader, StatusPill, Text, TextField } from '@/ui';

import type { Field } from './columns';
import { Note, own } from './parts';
import type { ImportFlowState } from './useImportFlow';
import { dayOrder, readDay, readPhone, readYes } from './values';

export function useFieldName() {
  const { t } = useTranslation();
  const terms = useTerms();
  return (f: Field) => (f === 'staff' ? terms.staff : t(`bring.match.field.${f}`));
}

/** Each column with three real values from the file and where it goes; then what has to be asked about the whole file. */
export function MatchStep({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  const dates = useDates();
  const fieldName = useFieldName();
  const [open, setOpen] = useState<number | null>(null);
  const table = flow.table!;
  const refused = new Map(flow.refused.map((r) => [r.column, r.why]));
  const three = (at: number) => [...new Set(table.rows.map((r) => r[at] ?? '').filter(Boolean))].slice(0, 3);
  const example = flow.askOrder ? flow.dates.find((d) => dayOrder([d]) === 'ask') : undefined;
  const shown = (order: 'dmy' | 'mdy') => {
    const day = example ? readDay(example, order, true) : null;
    return day ? dates.day(day, 'd MMMM yyyy') : '';
  };
  const yes = flow.offers.filter(readYes).length;
  const phones = table.rows.flatMap((_, i) => (flow.phones[i]?.trim() ? [{ before: flow.phones[i]!, after: readPhone(flow.phones[i]!, flow.lists.country_code, flow.codes[i] ?? '').value }] : [])).slice(0, 10);

  return (
    <View style={styles.body}>
      <Text color="textSecondary">{t('bring.match.hint')}</Text>
      <View style={styles.list}>
        {table.headings.map((heading, at) => {
          const why = refused.get(at);
          const field = flow.fields[at] ?? null;
          const title = heading || t('bring.match.column', { n: at + 1 });
          return (
            <ListRow
              key={at}
              title={title}
              meta={why ? [t(`bring.match.refused.${why}`)] : [three(at).map(own).join('  ·  ') || t('bring.match.empty')]}
              badges={<StatusPill tone={field ? 'primary' : 'neutral'} label={field ? fieldName(field) : t('bring.match.leaveOut')} wrap />}
              chevron={!why}
              onPress={why ? undefined : () => setOpen(at)}
              testID={`import-column-${at}`}
            />
          );
        })}
      </View>
      {flow.needs ? <Note testID="import-needs">{t(`bring.match.needs.${flow.needs}`)}</Note> : null}
      {flow.kind === 'services' && !flow.fields.includes('category') ? (
        <TextField label={t('bring.match.category')} hint={t('bring.match.categoryHint')} value={flow.category} onChangeText={flow.setCategory} maxLength={40} testID="import-category" />
      ) : null}
      {flow.currency && flow.currency !== flow.lists.currency ? <Note testID="import-currency">{t('bring.match.currency', { file: flow.currency, salon: flow.lists.currency })}</Note> : null}
      {example ? (
        <Labelled label={t('bring.match.order')} hint={t('bring.match.orderHint', { example: own(example) })}>
          <Choice
            options={(['dmy', 'mdy'] as const).map((key) => ({ key, label: t(`bring.match.${key}`, { date: shown(key) }) }))}
            value={flow.order as 'dmy'}
            onChange={flow.setOrder}
            testID="import-order"
          />
        </Labelled>
      ) : null}
      {phones.length ? (
        <View style={styles.section} testID="import-phones">
          <SectionHeader title={t('bring.match.phones')} />
          <Text variant="small" color="textSecondary">
            {t('bring.match.phonesHint')}
          </Text>
          <Card variant="outlined" style={styles.phones}>
            {phones.map((p, i) => (
              <View key={i} style={styles.phone}>
                <Text variant="small" color="textSecondary" tabular style={[styles.flex, styles.number]}>
                  {p.before}
                </Text>
                <Text variant="small" weight="medium" tabular color={p.after ? 'text' : 'textSecondary'} style={[styles.flex, p.after ? styles.number : null]}>
                  {p.after ?? t('bring.match.unreadable')}
                </Text>
              </View>
            ))}
          </Card>
        </View>
      ) : null}
      {yes > 0 ? (
        <View style={styles.section} testID="import-offers">
          <Text variant="bodyStrong">{t('bring.match.offers', { n: yes })}</Text>
          <CheckRow label={t('bring.match.offersTick')} value={flow.offersOk} onChange={flow.setOffersOk} testID="import-offers-ok" />
          {flow.offersOk && flow.offersDay ? (
            <>
              <DateField label={t('bring.match.offersOn')} value={flow.offersOn} onChange={(d) => flow.setOffersOn(d as BusinessDate | '')} error={flow.offersOn && flow.offersOn > flow.lists.today ? t('errors.future_date') : undefined} clearable testID="import-offers-on" />
              <Text variant="small" color="textSecondary">
                {t('bring.match.offersOnHint')}
              </Text>
            </>
          ) : null}
          <Text variant="small" color="textSecondary">
            {t('bring.match.offersHint')}
          </Text>
        </View>
      ) : null}
      <BottomSheet open={open !== null} onClose={() => setOpen(null)} title={t('bring.match.choose')}>
        {open !== null ? (
          <View style={styles.section}>
            <Text color="textSecondary">{[table.headings[open] ?? '', ...three(open)].filter(Boolean).map(own).join('  ·  ')}</Text>
            <Choice
              options={[...flow.choices.map((key) => ({ key: key as string, label: fieldName(key) })), { key: '', label: t('bring.match.leaveOut') }]}
              value={flow.fields[open] ?? ''}
              onChange={(key) => {
                flow.setField(open, (key || null) as Field | null);
                setOpen(null);
              }}
              testID="import-field"
            />
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  section: { gap: spacing.md },
  list: { gap: spacing.md },
  flex: { flex: 1 },
  phones: { gap: spacing.sm },
  phone: { flexDirection: 'row', gap: spacing.md },
  // A phone number reads left to right in every language.
  number: { writingDirection: 'ltr' },
});
