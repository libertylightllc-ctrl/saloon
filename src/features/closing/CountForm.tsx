import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useControls } from '@/features/controls/api';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useHoldUpdate } from '@/features/update/hold';
import { spacing } from '@/theme';
import {
  Button,
  Card,
  CheckRow,
  Fold,
  FormError,
  MoneyInput,
  SegmentTabs,
  Text,
  TextField,
  useToast,
} from '@/ui';

import { useSubmitCount, type ClosingPreview } from './api';
import { countedAgain, hasWords, isBig, NO_CHECKS, nextStep, stepFromError, type CountChecks, type CountStep } from './checks';
import { compact } from './count';
import { CountCheckSheet } from './CountCheckSheet';
import { DenominationSheet } from './DenominationSheet';
import { VarianceChip } from './ExpectedCard';

type TakenTo = 'bank' | 'owner';
type SendMode = 'draft' | 'submit' | 'approve';

/**
 * Counted cash, the difference (not with the blind count), cash taken out (owner, manager), the drawer-closed tick;
 * draft / send / approve. "Counted by" is always the person signed in. Only the owner sends and approves in one step;
 * a manager's count is approved by the owner or another manager, and a big difference only by the owner. Before an empty
 * drawer or a big difference is sent, CountCheckSheet asks about it.
 */
export function CountForm({ preview }: { preview: ClosingPreview }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { business, branch, member, role } = useWorkspace();
  const draft = preview.closing;
  const controls = useControls(branch.id);
  const submit = useSubmitCount(branch.id, business.id);
  const owner = role === 'owner';
  const cashOut = can(role, 'cashOut');

  const [counted, setCounted] = useState<number | null>(draft?.counted_cash_minor ?? null);
  const [denominations, setDenominations] = useState(draft?.denominations ?? {});
  const [countKey, setCountKey] = useState(0);
  const [reason, setReason] = useState(draft?.reason ?? '');
  const [takenOut, setTakenOut] = useState<number | null>(draft?.taken_out_minor || null);
  const [takenTo, setTakenTo] = useState<TakenTo>(draft?.taken_out_to ?? 'bank');
  const [confirmed, setConfirmed] = useState(false);
  const [counting, setCounting] = useState(false);
  const [checks, setChecks] = useState<CountChecks>(NO_CHECKS);
  const [asking, setAsking] = useState<{ step: CountStep; mode: SendMode } | null>(null);
  // A new version of the app never reloads over a count that is not sent yet.
  useHoldUpdate(
    confirmed ||
      counted !== (draft?.counted_cash_minor ?? null) ||
      reason !== (draft?.reason ?? '') ||
      takenOut !== (draft?.taken_out_minor || null),
  );

  const expected = preview.expected_cash_minor;
  // A reason is needed at or above the branch's limit; under it, optional. Blind: the server says when one is needed.
  const reasonFrom = controls.data?.cash_reason_minor ?? 0;
  // From this difference: count again, confirm the amount, and the owner approves.
  const bigFrom = controls.data?.cash_big_minor ?? Number.MAX_SAFE_INTEGER;
  const difference = counted !== null && expected !== null ? Math.abs(counted - expected) : 0;
  const differs = difference > 0;
  const needsReason = differs && (difference >= reasonFrom || isBig(difference, bigFrom));
  const takenTooMuch = takenOut !== null && counted !== null && takenOut > counted;
  const ready = counted !== null && confirmed && (!needsReason || hasWords(reason)) && !takenTooMuch;

  /** Another count from the person: what they answered was about the old one. */
  const changeCount = (value: number | null) => {
    setCounted(value);
    setChecks(NO_CHECKS);
  };

  const send = (mode: SendMode, count = counted, given = checks) => {
    const step = mode === 'draft' || count === null ? null : nextStep(count, expected, bigFrom, given);
    if (step) return setAsking({ step, mode });
    submit.mutate(
      {
        business_date: preview.business_date,
        counted_cash_minor: count,
        // A second count that says something else is not the notes and coins typed for the first.
        denominations: count === counted ? compact(denominations) : {},
        empty_confirmed: given.empty,
        counted_again_minor: given.again,
        difference_minor: given.difference,
        first_count_minor: given.first,
        drawer_closed_confirmed: confirmed,
        reason: reason.trim() || null,
        taken_out_minor: cashOut ? (takenOut ?? 0) : 0,
        taken_out_to: cashOut && takenOut ? takenTo : null,
        submit: mode !== 'draft',
        approve: mode === 'approve',
      },
      {
        onSuccess: () => {
          setAsking(null);
          toast(t(`closing.done.${mode}`));
        },
        // With the blind count the database asks; any other error shows under the form.
        onError: (error) => {
          const asked = stepFromError(error);
          setAsking(asked && { step: asked, mode });
        },
      },
    );
  };

  const answer = (given: CountChecks) => {
    setChecks(given);
    if (asking) send(asking.mode, counted, given);
  };
  const second = (value: number) => {
    if (counted === null || !asking) return;
    const next = countedAgain(counted, value, checks);
    setChecks(next.checks);
    if (next.count !== counted) {
      setCounted(next.count);
      setDenominations({});
      setCountKey((k) => k + 1);
    }
    send(asking.mode, next.count, next.checks);
  };

  return (
    <Card variant="outlined" style={styles.card}>
      <MoneyInput
        key={countKey}
        big
        label={t('closing.counted')}
        value={counted}
        onChange={changeCount}
        testID="closing-counted"
      />
      <Button
        label={t('closing.countNotes')}
        icon="banknote"
        variant="secondary"
        size="md"
        onPress={() => setCounting(true)}
        testID="closing-count-notes"
      />
      {counted !== null && expected !== null ? <VarianceChip counted={counted} expected={expected} /> : null}
      {differs || preview.blind ? (
        <TextField
          label={needsReason || preview.blind ? t('closing.reason') : t('closing.reasonOptional')}
          hint={t('closing.reasonHint', { amount: formatMoney(reasonFrom) })}
          value={reason}
          onChangeText={setReason}
          maxLength={200}
          error={needsReason && reason.trim().length >= 3 && !hasWords(reason) ? t('closing.check.inWords') : undefined}
          testID="closing-reason"
        />
      ) : null}

      <Text color="textSecondary" testID="closing-counted-by">
        {t('closing.countedByName', { name: member.display_name })}
      </Text>

      {/* Open by itself when a saved count already took some out. */}
      {cashOut ? (
        <Fold title={t('closing.takenOut')} testID="closing-take-out" startOpen={takenOut !== null}>
        <MoneyInput
          label={t('expenses.amount')}
          hint={t('closing.takenOutHint')}
          value={takenOut}
          onChange={setTakenOut}
          error={takenTooMuch ? t('closing.takenTooMuch', { amount: formatMoney(counted ?? 0) }) : undefined}
          testID="closing-taken-out"
        />
      {takenOut ? (
        <SegmentTabs<TakenTo>
          field
          items={[
            { key: 'bank', label: t('closing.takenTo.bank') },
            { key: 'owner', label: t('closing.takenTo.owner') },
          ]}
          value={takenTo}
          onChange={setTakenTo}
          testID="closing-taken-to"
        />
      ) : null}
        </Fold>
      ) : null}

      <CheckRow label={t('closing.confirm')} value={confirmed} onChange={setConfirmed} testID="closing-confirm" />
      {asking ? null : <FormError error={submit.error} />}
      <Button
        label={owner ? t('closing.approve') : t('closing.submit')}
        disabled={!ready}
        loading={submit.isPending}
        onPress={() => send(owner ? 'approve' : 'submit')}
        testID={owner ? 'closing-approve' : 'closing-submit'}
      />
      <Button
        label={t('closing.saveDraft')}
        variant="outline"
        size="md"
        disabled={submit.isPending}
        onPress={() => send('draft')}
        testID="closing-save-draft"
      />
      <DenominationSheet
        open={counting}
        initial={denominations}
        onClose={() => setCounting(false)}
        onDone={(counts, total) => {
          setDenominations(counts);
          changeCount(total);
          setCountKey((k) => k + 1);
          setCounting(false);
        }}
      />
      <CountCheckSheet
        step={asking?.step ?? null}
        count={counted ?? 0}
        expected={expected}
        first={checks.first}
        reason={reason}
        onReason={setReason}
        owner={owner}
        busy={submit.isPending}
        onEmpty={() => answer({ ...checks, empty: true })}
        onSecond={second}
        onConfirm={(confirmedDifference) => answer({ ...checks, difference: confirmedDifference })}
        onRecount={() => setAsking(null)}
        onClose={() => setAsking(null)}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
});
