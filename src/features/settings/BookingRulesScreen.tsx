/**
 * Settings → Branch → Booking Rules (Release 7): how late and how far ahead customers can book online, whether the salon
 * approves each booking first, the waitlist for full days, group bookings and the cancellation policy. Staff can always book any time.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { Choice, Field } from '@/features/leave/parts';
import { LockNote } from '@/features/plan/PlanLock';
import { formatDuration } from '@/lib/duration';
import { spacing } from '@/theme';
import { Button, FormError, HeaderBand, QueryState, Screen, SwitchRow, Text, useToast } from '@/ui';

import { DEFAULT_RULES, useBookingRules, useSaveBookingRules, withSaved, type BookingRules } from './bookingRulesApi';
import { PolicyRules } from './PolicyRules';

const NOTICE = [0, 30, 60, 120, 240, 720, 1440, 2880];
const AHEAD = [7, 14, 30, 60, 90, 180];
const ANSWER = [1, 2, 4, 12, 24, 48];

export function BookingRulesScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const { branch } = useWorkspace();
  const saved = useBookingRules(branch.id);
  const save = useSaveBookingRules(branch.id);
  const [changed, setChanged] = useState<Partial<BookingRules>>({});
  const rules: BookingRules = { ...DEFAULT_RULES, ...saved.data, ...changed };
  const set = (patch: Partial<BookingRules>) => setChanged((c) => ({ ...c, ...patch }));
  const pick = (choices: number[], now: number, text: (n: number) => string) =>
    withSaved(choices, now).map((n) => ({ key: String(n), label: text(n) }));

  return (
    <Screen
      header={<HeaderBand title={t('bookingRules.title')} subtitle={branch.name} onBack />}
      footer={
        <Button
          label={t('common.save')}
          disabled={!saved.isSuccess}
          loading={save.isPending}
          onPress={() => save.mutate(rules, { onSuccess: () => { setChanged({}); toast(t('bookingRules.saved')); } })}
          testID="booking-rules-save"
        />
      }
    >
      <QueryState query={saved}>
        {() => (
          <View style={styles.body}>
            <Text color="textSecondary">{t('bookingRules.intro')}</Text>
            <Field label={t('bookingRules.notice')} hint={t('bookingRules.noticeHint')}>
              <Choice
                options={pick(NOTICE, rules.min_notice_min, (n) => (n === 0 ? t('bookingRules.noNotice') : formatDuration(t, n)))}
                value={String(rules.min_notice_min)}
                onChange={(k) => set({ min_notice_min: Number(k) })}
                testID="rule-notice"
              />
            </Field>
            <Field label={t('bookingRules.ahead')} hint={t('bookingRules.aheadHint')}>
              <Choice
                options={pick(AHEAD, rules.days_ahead, (n) => t('common.durationD', { count: n }))}
                value={String(rules.days_ahead)}
                onChange={(k) => set({ days_ahead: Number(k) })}
                testID="rule-ahead"
              />
            </Field>
            <SwitchRow label={t('bookingRules.approve')} hint={t('bookingRules.approveHint')} value={rules.approve_first} onChange={(approve_first) => set({ approve_first })} testID="rule-approve" />
            {rules.approve_first ? (
              <Field label={t('bookingRules.answer')} hint={t('bookingRules.answerHint')}>
                <Choice
                  options={pick(ANSWER, rules.answer_hours, (n) => t('common.durationH', { count: n }))}
                  value={String(rules.answer_hours)}
                  onChange={(k) => set({ answer_hours: Number(k) })}
                  testID="rule-answer"
                />
              </Field>
            ) : null}
            <LockNote feature="waitlist">
              <SwitchRow label={t('bookingRules.waitlist')} hint={t('bookingRules.waitlistHint')} value={rules.waitlist_on} onChange={(waitlist_on) => set({ waitlist_on })} testID="rule-waitlist" />
            </LockNote>
            {/* A pet salon's page takes several pets of one owner instead. */}
            {branch.mode === 'pets' ? null : (
              <LockNote feature="group_bookings">
                <SwitchRow label={t('groups.rule')} hint={t('groups.ruleHint')} value={rules.groups_on} onChange={(groups_on) => set({ groups_on })} testID="rule-groups" />
              </LockNote>
            )}
            <PolicyRules rules={rules} onChange={set} />
            <FormError error={save.error} />
          </View>
        )}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({ body: { gap: spacing['2xl'] } });
