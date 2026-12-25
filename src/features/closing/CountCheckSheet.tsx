/**
 * The questions before a cash count is sent (owner's choices of 25 Dec 2026): is the drawer really empty, count it a
 * second time, and confirm the missing amount with a reason in words.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { formatMoney, type Minor } from '@/lib/money';
import { spacing } from '@/theme';
import { BottomSheet, Button, MoneyInput, Text, TextField } from '@/ui';

import { hasWords, type CountStep } from './checks';
import { MoneyLine } from './ExpectedCard';

export interface CountQuestion {
  step: CountStep | null;
  count: Minor;
  /** Null with the blind count. */
  expected: Minor | null;
  /** The first count, when the second one said something else. */
  first: Minor | null;
  reason: string;
  onReason: (reason: string) => void;
  owner: boolean;
  busy: boolean;
  onEmpty: () => void;
  onSecond: (count: Minor) => void;
  onConfirm: (difference: Minor) => void;
  /** Back to the form, to type another count. */
  onRecount: () => void;
  onClose: () => void;
}

export function CountCheckSheet(q: CountQuestion) {
  const { t } = useTranslation();
  const title = q.step === 'empty' ? t('closing.check.emptyTitle') : q.step === 'confirm' ? t('closing.check.confirmTitle') : t('closing.check.again');
  return (
    <BottomSheet open={q.step !== null} onClose={q.onClose} title={title}>
      {q.step === 'empty' ? <Empty {...q} /> : null}
      {q.step === 'again' ? <Again key={`${q.count}-${q.first}`} {...q} /> : null}
      {q.step === 'confirm' && q.expected !== null ? <Confirm {...q} expected={q.expected} /> : null}
    </BottomSheet>
  );
}

function Empty(q: CountQuestion) {
  const { t } = useTranslation();
  const counted = formatMoney(q.count);
  return (
    <View style={styles.stack} testID="closing-check-empty">
      <Text>
        {q.expected === null ? t('closing.check.emptyBlind', { counted }) : t('closing.check.emptyBody', { counted, expected: formatMoney(q.expected) })}
      </Text>
      <Button label={t('closing.check.again')} onPress={q.onRecount} disabled={q.busy} testID="closing-check-recount" />
      <Button label={t('closing.check.emptyYes')} variant="outline" loading={q.busy} onPress={q.onEmpty} testID="closing-check-empty-yes" />
    </View>
  );
}

function Again(q: CountQuestion) {
  const { t } = useTranslation();
  const [second, setSecond] = useState<Minor | null>(null);
  return (
    <View style={styles.stack} testID="closing-check-again">
      <Text testID="closing-check-again-text">
        {q.first === null ? t('closing.check.againBody') : t('closing.check.differ', { first: formatMoney(q.first), now: formatMoney(q.count) })}
      </Text>
      <MoneyInput label={t('closing.check.second')} value={second} onChange={setSecond} testID="closing-second-count" />
      <Button
        label={t('closing.check.next')}
        disabled={second === null}
        loading={q.busy}
        onPress={() => second !== null && q.onSecond(second)}
        testID="closing-check-next"
      />
    </View>
  );
}

function Confirm({ expected, ...q }: CountQuestion & { expected: Minor }) {
  const { t } = useTranslation();
  const difference = q.count - expected;
  const wordless = q.reason.trim().length >= 3 && !hasWords(q.reason);
  return (
    <View style={styles.stack} testID="closing-check-confirm">
      <Text variant="h2" testID="closing-check-amount">
        {t(difference < 0 ? 'closing.check.missing' : 'closing.check.extra', { amount: formatMoney(Math.abs(difference)) })}
      </Text>
      <View style={styles.lines}>
        <MoneyLine label={t('closing.expected')} value={expected} />
        <MoneyLine label={t('closing.counted')} value={q.count} />
      </View>
      <TextField
        label={t('closing.reason')}
        value={q.reason}
        onChangeText={q.onReason}
        maxLength={200}
        error={wordless ? t('closing.check.inWords') : undefined}
        testID="closing-check-reason"
      />
      <Text variant="small" color="textSecondary" testID="closing-check-note">
        {t(q.owner ? 'closing.check.kept' : 'closing.check.ownerApproves')}
      </Text>
      <Button
        label={t(q.owner ? 'closing.check.close' : 'closing.check.send')}
        disabled={!hasWords(q.reason)}
        loading={q.busy}
        onPress={() => q.onConfirm(difference)}
        testID="closing-check-send"
      />
      <Button label={t('closing.check.again')} variant="ghost" disabled={q.busy} onPress={q.onRecount} testID="closing-check-recount" />
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  lines: { gap: spacing.sm },
});
