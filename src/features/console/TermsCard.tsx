import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { businessDate } from '@/lib/dates';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, FormError, QueryState, Text, TextField, useToast } from '@/ui';

import { useAdminTerms, useSetTermsVersion, type TermsSettings } from './privacyApi';

/**
 * Console → Settings → Terms (still-open brief of 29 Nov 2026, Part 3.4): the date of the current terms and how many
 * accounts accepted them. When the wording changes, the new date (after the current one, not in the future) with a
 * reason, confirmed: every owner then accepts the new terms at their next sign-in. In Changes.
 */
export function TermsCard() {
  const terms = useAdminTerms();
  return <QueryState query={terms}>{(s) => <TermsForm s={s} />}</QueryState>;
}

/** "2026-12-01" when it is a real day after the current terms and not after today; else null. */
export function newTermsDate(text: string, current: string, today: string): string | null {
  const v = text.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return null;
  return v > current && v <= today ? v : null;
}

function TermsForm({ s }: { s: TermsSettings }) {
  const { t } = useTranslation();
  const toast = useToast();
  const dates = useDates();
  const set = useSetTermsVersion();
  const today = businessDate(new Date(), 'Asia/Dubai');
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const [confirming, setConfirming] = useState(false);
  const value = newTermsDate(date, s.terms_version, today);
  const ok = value !== null && reason.trim().length >= 3;
  const long = (d: string) => dates.day(d, 'd MMM yyyy');
  return (
    <Card variant="outlined" style={styles.card} testID="console-terms">
      <Text variant="h4">{t('console.terms.title')}</Text>
      <Text testID="console-terms-current">
        {t('console.terms.current', { date: long(s.terms_version), accepted: s.accepted, accounts: s.accounts })}
      </Text>
      <Text color="textSecondary">{t('console.terms.hint')}</Text>
      <TextField
        label={t('console.terms.date')}
        hint={t('console.terms.dateHint')}
        value={date}
        onChangeText={(v) => {
          setDate(v);
          setConfirming(false);
        }}
        maxLength={10}
        error={date.trim() && value === null ? t('console.terms.dateInvalid', { date: long(s.terms_version) }) : undefined}
        testID="console-terms-date"
      />
      <TextField label={t('console.terms.reason')} value={reason} onChangeText={setReason} maxLength={300} testID="console-terms-reason" />
      <FormError error={set.error} />
      {confirming && value ? (
        <View style={styles.card} testID="console-terms-confirm">
          <Text variant="bodyStrong">{t('console.terms.confirm', { date: long(value) })}</Text>
          <View style={styles.row}>
            <Button
              label={t('console.terms.yes')}
              variant="danger"
              loading={set.isPending}
              onPress={() =>
                set.mutate(
                  { version: value, reason },
                  {
                    onSuccess: () => {
                      setConfirming(false);
                      setReason('');
                      setDate('');
                      toast(t('console.terms.saved', { date: long(value) }));
                    },
                  },
                )
              }
              testID="console-terms-yes"
            />
            <Button label={t('common.cancel')} variant="ghost" onPress={() => setConfirming(false)} />
          </View>
        </View>
      ) : (
        <Button label={t('console.terms.set')} variant="secondary" size="md" disabled={!ok} onPress={() => setConfirming(true)} testID="console-terms-set" />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
});
