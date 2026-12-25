import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Choice } from '@/features/leave/parts';
import { spacing } from '@/theme';
import { Button, Card, FormError, KpiCard, KpiGrid, ListRow, SectionHeader, Text } from '@/ui';

import { Bar, money, Note, own, useAnswerWords, useReason } from './parts';
import { answerKey, isOpen, type PlannedRow, type Question, type Reason, type Topic } from './plan';
import type { ImportFlowState } from './useImportFlow';

const TOPICS: Topic[] = ['person', 'price', 'clash', 'balance', 'value'];
const FIRST = 5;
const MORE = 50;

/** What will happen, before anything is saved: the numbers, every question, and every row that stays out with its reason. */
export function PreviewStep({ flow }: { flow: ImportFlowState }) {
  const { t } = useTranslation();
  if (flow.checking) {
    const label = t('bring.preview.checking', flow.checking);
    return (
      <View style={styles.section} testID="import-checking">
        <Text>{label}</Text>
        <Bar done={flow.checking.done} total={flow.checking.total} label={label} />
      </View>
    );
  }
  // Rows a value question can still bring in are in their own list above, not here.
  const out = flow.outs.filter((o) => o.row.out !== null || !o.row.value).filter((o) => !flow.questions.some((q) => q.row === o.row.row));
  return (
    <View style={styles.body}>
      <KpiGrid minCell={120}>
        {(['fresh', 'here', 'open', 'out'] as const).map((k) => (
          <KpiCard key={k} label={t(`bring.preview.${k}`)} value={String(flow.tally[k])} testID={`import-tally-${k}`} />
        ))}
      </KpiGrid>
      <FormError error={flow.error} />
      {flow.sending === 0 && !flow.error && !flow.questions.length ? <Note testID="import-nothing">{t('bring.preview.nothing')}</Note> : null}
      {TOPICS.map((topic) => {
        const list = flow.questions.filter((q) => q.topic === topic);
        return list.length ? <Group key={topic} topic={topic} list={list} flow={flow} /> : null;
      })}
      {out.length ? (
        <View style={styles.section} testID="import-out">
          <SectionHeader title={t('bring.preview.outTitle')} />
          <OutList out={out} />
        </View>
      ) : null}
      <Text variant="small" color="textSecondary">
        {t('bring.preview.quiet')}
      </Text>
    </View>
  );
}

/** One kind of question: an answer for all of them, or for each. */
function Group({ topic, list, flow }: { topic: Topic; list: Question[]; flow: ImportFlowState }) {
  const { t } = useTranslation();
  const words = useAnswerWords();
  const reason = useReason();
  const [shown, setShown] = useState(FIRST);
  const options = list[0]!.options.map((key) => ({ key, label: words({ topic }, key) }));
  const value = (q: Question) => flow.answers[answerKey(q.row, topic)] ?? (topic === 'value' ? 'leave' : topic === 'balance' ? 'keep' : undefined);
  const all = list.every((q) => value(q) === value(list[0]!)) ? value(list[0]!) : undefined;
  const open = list.filter((q) => isOpen(q, flow.answers)).length;
  return (
    <View style={styles.section} testID={`import-ask-${topic}`}>
      <SectionHeader title={`${t(`bring.preview.topic.${topic}`)} (${list.length})`} />
      <Text variant="small" color="textSecondary">
        {t(`bring.preview.topicHint.${topic}`)}
      </Text>
      {list.length > 1 ? (
        <Card variant="tinted" style={styles.all}>
          <Text variant="bodyStrong">{t('bring.preview.sameForAll')}</Text>
          <Choice options={options} value={all as (typeof options)[number]['key']} onChange={(a) => flow.answer(list.map((q) => q.row), topic, a)} testID={`import-all-${topic}`} />
        </Card>
      ) : null}
      {list.slice(0, shown).map((q) => (
        <Card key={q.row} variant="outlined" style={styles.question}>
          <Text variant="bodyStrong">{q.title || t('bring.preview.line', { n: q.line })}</Text>
          <Text variant="small" color="textSecondary">
            {[q.title && t('bring.preview.line', { n: q.line }), q.detail && own(q.detail)].filter(Boolean).join(' · ')}
          </Text>
          <Text variant="small">
            {topic === 'person'
              ? t('bring.preview.sameAs', { name: own(q.other || '—') })
              : topic === 'price'
                ? t('bring.preview.myPrice', { price: money(q.otherPrice ?? 0, flow.lists.currency) })
                : reason(q.reason, q)}
          </Text>
          <Choice options={options} value={value(q) as (typeof options)[number]['key']} onChange={(a) => flow.answer([q.row], topic, a)} testID={`import-q-${topic}-${q.row}`} />
        </Card>
      ))}
      {list.length > shown ? <Button label={t('bring.preview.more', { n: list.length - shown })} variant="ghost" size="md" onPress={() => setShown((n) => n + MORE)} testID={`import-more-${topic}`} /> : null}
      {open > 0 && open < list.length ? <Text variant="small">{t('bring.preview.left', { n: open })}</Text> : null}
    </View>
  );
}

/** The rows that stay out, each with its line in the file and why. */
export function OutList({ out }: { out: readonly { row: PlannedRow; reason: Reason }[] }) {
  const { t } = useTranslation();
  const reason = useReason();
  const [shown, setShown] = useState(FIRST);
  return (
    <View style={styles.section}>
      {out.slice(0, shown).map((o) => (
        <ListRow key={o.row.row} title={o.row.title || t('bring.preview.line', { n: o.row.line })} meta={[...(o.row.title ? [t('bring.preview.line', { n: o.row.line })] : []), { text: reason(o.reason, o.row), tone: 'error' }]} testID={`import-out-${o.row.row}`} />
      ))}
      {out.length > shown ? <Button label={t('bring.preview.more', { n: out.length - shown })} variant="ghost" size="md" onPress={() => setShown((n) => n + MORE)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.xl },
  section: { gap: spacing.md },
  all: { gap: spacing.sm },
  question: { gap: spacing.sm },
});
