/** Booking Flags on the customer's page (Release 7 C-1): what is set, since when and why, and setting or removing it. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { phoneOk } from '@/lib/phone';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { BottomSheet, Button, Card, Chip, FormError, SectionHeader, Text, useToast } from '@/ui';

import { FlagBadges } from './FlagBadges';
import { FLAG_KINDS, FLAG_REASONS, flagDays, isFlagReason, maySetFlags, MISSED_ENOUGH, useChangeFlag, useCustomerFlags, type CustomerFlag, type FlagKind, type FlagReason } from './flags';

export function CustomerFlags({ customerId, phone, noShows }: { customerId: string; phone: string | null; noShows: number }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch, business, role } = useWorkspace();
  const flags = useCustomerFlags(branch.id, [customerId]).get(customerId) ?? [];
  const change = useChangeFlag(customerId);
  const [asking, setAsking] = useState<FlagKind | null>(null);
  const [reason, setReason] = useState<FlagReason | null>(null);
  const mayChange = maySetFlags(role);
  // The booking page knows a customer by the number they type.
  const unreachable = !phone?.trim() || !phoneOk(phone, business.country_code);
  // Removing answers on the card itself; a sheet has its own message.
  const failed = asking ? null : change.error;
  const close = () => {
    setAsking(null);
    setReason(null);
    change.reset();
  };
  if (!mayChange && flags.length === 0) return null;
  const free = FLAG_KINDS.filter((k) => !flags.some((f) => f.kind === k));

  return (
    <View style={styles.block} testID="customer-flags">
      <SectionHeader title={t('flags.title')} />
      {flags.map((f) => (
        <FlagCard
          key={f.kind}
          flag={f}
          idle={mayChange && f.kind === 'blocked' && unreachable}
          onRemove={mayChange ? () => change.mutate({ kind: f.kind, reason: null }, { onSuccess: () => toast(t('flags.removed')) }) : undefined}
          busy={change.isPending && asking === null}
        />
      ))}
      {mayChange && flags.length === 0 && noShows >= MISSED_ENOUGH ? (
        <Card variant="tinted" testID="flag-suggest">
          <Text>{t('flags.suggest', { count: noShows })}</Text>
        </Card>
      ) : null}
      <FormError error={failed} />
      {mayChange && free.length ? (
        <View style={styles.row}>
          {free.map((k) => (
            <Button key={k} label={t(`flags.set.${k}`)} variant="outline" size="md" onPress={() => { change.reset(); setAsking(k); }} testID={`flag-set-${k}`} />
          ))}
        </View>
      ) : null}
      <BottomSheet open={asking !== null} onClose={close} title={asking ? t(`flags.${asking}`) : ''}>
        <View style={styles.sheet}>
          {asking ? <Text color="textSecondary">{t(`flags.hint.${asking}`)}</Text> : null}
          {asking === 'blocked' && unreachable ? <NoNumber testID="flag-no-number" /> : null}
          <Text variant="bodyStrong">{t('flags.reason')}</Text>
          <View style={styles.row}>
            {FLAG_REASONS.map((r) => (
              <Chip key={r} label={t(`flags.reasons.${r}`)} selected={reason === r} onPress={() => setReason(r)} testID={`flag-reason-${r}`} />
            ))}
          </View>
          <Text variant="small" color="textSecondary">
            {t('flags.reasonHint')}
          </Text>
          <FormError error={change.error} />
          <Button
            label={asking ? t(`flags.set.${asking}`) : ''}
            loading={change.isPending}
            disabled={!reason}
            onPress={() => change.mutate({ kind: asking!, reason }, { onSuccess: () => { close(); toast(t('flags.saved')); } })}
            testID="flag-save"
          />
        </View>
      </BottomSheet>
    </View>
  );
}

function NoNumber({ testID }: { testID: string }) {
  const { t } = useTranslation();
  return (
    <Card variant="tinted" testID={testID}>
      <Text>{t('flags.noNumber')}</Text>
    </Card>
  );
}

function FlagCard({ flag, idle, onRemove, busy }: { flag: CustomerFlag; idle: boolean; onRemove?: () => void; busy: boolean }) {
  const { t } = useTranslation();
  const dates = useDates();
  const { business } = useWorkspace();
  const days = flagDays(flag.set_at, new Date());
  const since = t('flags.since', { date: dates.at(new Date(flag.set_at), business.timezone, 'd MMM yyyy') });
  return (
    <Card variant="outlined" style={styles.card} testID={`flag-card-${flag.kind}`}>
      <View style={styles.row}>
        <FlagBadges flags={[flag]} />
      </View>
      <Text color="textSecondary">{t(`flags.hint.${flag.kind}`)}</Text>
      {idle ? <NoNumber testID="flag-idle" /> : null}
      {flag.reason ? <Text testID="flag-why">{isFlagReason(flag.reason) ? t(`flags.reasons.${flag.reason}`) : flag.reason}</Text> : null}
      <Text variant="small" color="textSecondary" testID="flag-since">
        {[since, days ? t('common.durationD', { count: days }) : null, flag.set_by].filter(Boolean).join(' · ')}
      </Text>
      {onRemove ? (
        <View style={styles.row}>
          <Button label={t('common.remove')} variant="outline" size="md" loading={busy} onPress={onRemove} testID={`flag-remove-${flag.kind}`} />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  block: { gap: spacing.md },
  card: { gap: spacing.sm },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sheet: { gap: spacing.md },
});
