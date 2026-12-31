/**
 * A membership on the customer page (Release 3, redrawn in Release 3.1 parts E and H 31–32): its badge (Paused Until …
 * for a travel pause), what it gives and costs, the visits left this month with a bar, the next payment, the steps on
 * it (a WhatsApp reminder, Pause, Cancel) and its details (MembershipDetails).
 */
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { shiftBusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { labelled } from '@/lib/punctuation';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, Text } from '@/ui';

import type { CustomerMembership } from '../balances';
import { useBenefitLabel } from '../MembershipsScreen';
import type { PrepaidStep } from '../PrepaidSteps';
import { BadgePill } from './BadgePill';
import { LeftBar } from './LeftBar';
import { canPause, membershipBadge, withLeft } from './look';
import { MembershipDetails } from './MembershipDetails';

export function MembershipCard({
  m,
  onStep,
  remind,
}: {
  m: CustomerMembership;
  onStep: (step: PrepaidStep) => void;
  /** The WhatsApp reminder button (null without a phone). */
  remind: (text: string, testID: string) => ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const { role } = useWorkspace();
  const benefit = useBenefitLabel();
  const day = (d: string) => dates.day(d, 'd MMM yyyy');
  const say = (label: string, value: string) => labelled(label, value, i18n.language);
  const running = m.status === 'active';
  const steps = running && (can(role, 'manageBalances') || can(role, 'refund'));
  return (
    <Card variant="outlined" style={styles.card} testID={`customer-membership-${m.name}`}>
      <View style={styles.head}>
        <Text variant="bodyStrong" style={styles.flex}>
          {m.name}
        </Text>
        <BadgePill look={membershipBadge(m)} testID={`membership-badge-${m.name}`} />
      </View>
      <Text>{[benefit(m), formatMoney(m.monthly_price_minor)].join(' · ')}</Text>
      {m.visits_per_month !== null && m.visits_left !== null ? (
        <LeftBar
          label={t('prepaid.common.leftOf', withLeft({ total: m.visits_per_month }, m.visits_left))}
          left={m.visits_left}
          total={m.visits_per_month}
          testID={`membership-left-${m.name}`}
        />
      ) : null}
      {running ? (
        <Text variant="small" color="textSecondary">
          {say(t('prepaid.common.nextPayment'), day(m.due_on))}
        </Text>
      ) : null}
      {steps ? (
        <View style={styles.actions}>
          {m.state === 'grace'
            ? // In the grace days: was due, pay by the last day (the owner, 17 Dec).
              remind(
                t('prepaid.receipt.membershipLate', {
                  membership: m.name,
                  date: day(m.due_on),
                  last: day(shiftBusinessDate(m.due_on, m.grace_days)),
                }),
                'membership-remind',
              )
            : m.due_soon
              ? remind(
                  t('prepaid.receipt.membershipRenews', {
                    membership: m.name,
                    date: day(m.due_on),
                  }),
                  'membership-remind',
                )
              : null}
          {can(role, 'manageBalances') && canPause(m) ? (
            <Button
              label={t('prepaid.pause.button')}
              size="sm"
              variant="secondary"
              onPress={() => onStep({ kind: 'pause', membership: m })}
              testID="membership-pause"
            />
          ) : null}
          <Button
            label={t('prepaid.memberships.cancel')}
            size="sm"
            variant="secondary"
            onPress={() => onStep({ kind: 'cancel', membership: m })}
            testID="membership-cancel"
          />
        </View>
      ) : null}
      <MembershipDetails m={m} />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
});
