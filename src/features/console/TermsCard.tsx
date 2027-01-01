import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { businessDate, shiftBusinessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, Chip, FormError, QueryState, Text, TextField, useToast } from '@/ui';

import { useAdminTerms, useChangeLegalPage, type LegalPage, type TermsSettings } from './privacyApi';

/**
 * Console → Settings → Terms And Privacy (owner, 30 Dec 2026): "Last updated" of each page, and since when owners accept
 * again. A small change sets only that page's date; an important one also asks every owner at their next sign-in, after a
 * second question. Each change has a reason and stands in Changes.
 */
export function TermsCard() {
  const terms = useAdminTerms();
  return <QueryState query={terms}>{(s) => <TermsForm s={s} />}</QueryState>;
}

/** "2026-12-01" when it is a real day, not before `from` and not after today; else null. */
export function changeDate(text: string, from: string, today: string): string | null {
  const v = text.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return null;
  return v >= from && v <= today ? v : null;
}

/** The first day a change may have: never before the page's last date; an important one also after "accept again since". */
export function firstDate(s: TermsSettings, page: LegalPage, important: boolean): string {
  const last = page === 'terms' ? s.terms_updated : s.privacy_updated;
  const next = shiftBusinessDate(s.terms_version, 1);
  return important && next > last ? next : last;
}

function TermsForm({ s }: { s: TermsSettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const change = useChangeLegalPage();
  const today = businessDate(new Date(), 'Asia/Dubai');
  // Nothing is chosen at the start: the kind decides whether everybody is asked.
  const [page, setPage] = useState<LegalPage | null>(null);
  const [important, setImportant] = useState<boolean | null>(null);
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [step, setStep] = useState<0 | 1 | 2>(0);
  const from = page && important !== null ? firstDate(s, page, important) : null;
  const value = from ? changeDate(date, from, today) : null;
  const ok = value !== null && reason.trim().length >= 3;
  const long = (d: string) => dates.day(d, 'd MMM yyyy');
  const edit =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      setStep(0);
      change.reset();
    };
  const pickPage = edit(setPage);
  const pickKind = edit(setImportant);
  const words = { page: page ? t(`legal.${page}.title`) : '', date: value ? long(value) : '' };
  const save = () => {
    if (!page || important === null || !value) return;
    change.mutate(
      { page, date: value, important, reason },
      {
        onSuccess: () => {
          setStep(0);
          setPage(null);
          setImportant(null);
          setReason('');
          setDate('');
          toast(t(important ? 'console.terms.saved' : 'console.terms.savedSmall', words));
        },
      },
    );
  };
  return (
    <Card variant="outlined" style={styles.card} testID="console-terms">
      <Text variant="h4">{t('console.terms.title')}</Text>
      <View style={styles.lines}>
        <Text testID="console-terms-updated">{t('console.terms.termsLine', { date: long(s.terms_updated) })}</Text>
        <Text testID="console-privacy-updated">{t('console.terms.privacyLine', { date: long(s.privacy_updated) })}</Text>
        <Text testID="console-terms-current">
          {t('console.terms.current', { date: long(s.terms_version), accepted: s.accepted, accounts: s.accounts })}
        </Text>
      </View>
      <Text color="textSecondary">{t('console.terms.hint')}</Text>
      <Text variant="bodyStrong">{t('console.terms.page')}</Text>
      <View style={styles.row}>
        <Chip label={t('legal.terms.title')} selected={page === 'terms'} onPress={() => pickPage('terms')} testID="console-terms-page-terms" />
        <Chip label={t('legal.privacy.title')} selected={page === 'privacy'} onPress={() => pickPage('privacy')} testID="console-terms-page-privacy" />
      </View>
      <Text variant="bodyStrong">{t('console.terms.kind')}</Text>
      <View style={styles.row}>
        <Chip label={t('console.terms.small')} selected={important === false} onPress={() => pickKind(false)} testID="console-terms-small" />
        <Chip label={t('console.terms.important')} selected={important === true} onPress={() => pickKind(true)} testID="console-terms-important" />
      </View>
      {/* What counts as small is always in sight, before a choice too. */}
      <Text color="textSecondary" testID="console-terms-kind-hint">
        {t(important ? 'console.terms.importantHint' : 'console.terms.smallHint')}
      </Text>
      <TextField
        label={t('console.terms.date')}
        hint={t('console.terms.dateHint')}
        value={date}
        onChangeText={edit(setDate)}
        maxLength={10}
        error={date.trim() && from && value === null ? t('console.terms.dateInvalid', { date: long(from) }) : undefined}
        testID="console-terms-date"
      />
      <TextField label={t('console.terms.reason')} value={reason} onChangeText={edit(setReason)} maxLength={300} testID="console-terms-reason" />
      <FormError error={change.error} />
      {step > 0 && value ? (
        <View style={styles.card} testID="console-terms-confirm">
          <Text variant="bodyStrong">
            {step === 2
              ? t('console.terms.confirmTwice', { accounts: s.accounts })
              : t(important ? 'console.terms.confirm' : 'console.terms.confirmSmall', words)}
          </Text>
          <View style={styles.row}>
            <Button
              label={t(step === 2 ? 'console.terms.yesTwice' : important ? 'console.terms.yes' : 'console.terms.yesSmall')}
              variant={important ? 'danger' : 'primary'}
              loading={change.isPending}
              onPress={() => (important && step === 1 ? setStep(2) : save())}
              testID={step === 2 ? 'console-terms-yes-twice' : 'console-terms-yes'}
            />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setStep(0)} testID="console-terms-no" />
          </View>
        </View>
      ) : (
        <Button
          label={t(important ? 'console.terms.set' : 'console.terms.setSmall')}
          variant="secondary"
          size="md"
          disabled={!ok}
          onPress={() => setStep(1)}
          testID="console-terms-set"
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  lines: { gap: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
