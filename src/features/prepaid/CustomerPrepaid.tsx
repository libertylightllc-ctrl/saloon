/**
 * The customer page (Release 3): their packages (shared ones too), memberships, stamps and points, with what is left,
 * and the steps the login may take: refund unused sessions, extend, who can use it, cancel a membership, stamps or
 * points by hand. Each step is a sheet (PrepaidSteps.tsx); the database decides and logs.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { shiftBusinessDate } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { labelled } from '@/lib/punctuation';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Card, SectionHeader, StatusPill, Text } from '@/ui';

import { useCustomerBalances, type CustomerMembership, type CustomerPackage } from './balances';
import { useBenefitLabel } from './MembershipsScreen';
import { PrepaidSteps, type PrepaidStep } from './PrepaidSteps';

export function CustomerPrepaid({ customerId, customerName, phone }: { customerId: string; customerName: string; phone: string | null }) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const { business, branch, role } = useWorkspace();
  const balances = useCustomerBalances(business.id, branch.id, customerId);
  const benefit = useBenefitLabel();
  const [step, setStep] = useState<PrepaidStep | null>(null);
  const b = balances.data;
  if (!b || (!b.packages.length && !b.memberships.length && !b.loyalty)) return null;
  const day = (d: string) => dates.day(d as never, 'd MMM yyyy');
  const say = (label: string, value: string) => labelled(label, value, i18n.language);
  // The reminder (package ending within 14 days, membership due within 7): a WhatsApp message from the salon's phone.
  const remind = (text: string) => void Linking.openURL(`https://wa.me/${waNumber(phone, dialCodeOf(business.country_code))}?text=${encodeURIComponent(text)}`);
  const remindButton = (text: string, testID: string) =>
    phone ? <Button label={t('home.tomorrow.send')} icon="messageCircle" size="sm" variant="secondary" onPress={() => remind(text)} testID={testID} /> : null;

  const packagePill = (k: CustomerPackage) =>
    k.status === 'refunded' ? (
      <StatusPill tone="neutral" label={t('receipt.refunded')} />
    ) : k.status === 'expired' ? (
      <StatusPill status="expired" />
    ) : k.status === 'used_up' ? (
      <StatusPill tone="neutral" label={t('prepaid.common.ended')} />
    ) : k.ends_soon ? (
      <StatusPill tone="warning" label={t('prepaid.common.endingSoon')} />
    ) : null;
  const membershipPill = (m: CustomerMembership) =>
    m.status === 'cancelled' ? (
      <StatusPill status="cancelled" />
    ) : m.state === 'grace' ? (
      <StatusPill tone="warning" label={t('prepaid.common.gracePeriod')} />
    ) : m.state === 'paused' ? (
      <StatusPill tone="warning" label={t('prepaid.common.paused')} />
    ) : m.due_soon ? (
      <StatusPill status="due_soon" />
    ) : null;

  return (
    <View style={styles.body} testID="customer-prepaid">
      {b.packages.length ? <SectionHeader title={t('prepaid.packages.title')} /> : null}
      {b.packages.map((k) => {
        const mine = k.holder_id === customerId;
        const running = k.status === 'active';
        return (
          <Card key={k.id} variant="outlined" style={styles.card} testID={`customer-package-${k.name}`}>
            <View style={styles.head}>
              <Text variant="bodyStrong" style={styles.flex}>
                {k.name}
              </Text>
              {packagePill(k)}
            </View>
            {k.items.map((i) => (
              <Text key={i.id} tabular>
                {say(i.name, `${t('prepaid.common.countLeft', { count: i.left })} / ${i.sessions}`)}
              </Text>
            ))}
            <Text variant="small" color="textSecondary">
              {[
                k.valid_until ? t('prepaid.common.validUntil', { date: day(k.valid_until) }) : t('prepaid.common.noExpiry'),
                mine ? null : t('prepaid.packages.sharedBy', { name: k.holder_name }),
                mine && k.users.length ? say(t('prepaid.packages.whoCanUse'), k.users.map((u) => u.name).join(', ')) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {mine ? (
              <View style={styles.actions}>
                {running && can(role, 'refund') && k.items.some((i) => i.left > 0) ? (
                  <Button label={t('prepaid.packages.refundUnused')} size="sm" variant="secondary" onPress={() => setStep({ kind: 'refund', pkg: k })} testID="package-refund" />
                ) : null}
                {k.status !== 'refunded' && k.valid_until && can(role, 'managePrepaid') ? (
                  <Button label={t('prepaid.packages.newEndDate')} size="sm" variant="secondary" onPress={() => setStep({ kind: 'extend', pkg: k })} testID="package-extend" />
                ) : null}
                {running && k.ends_soon && k.valid_until
                  ? remindButton(
                      t('prepaid.receipt.packageEnds', { package: k.name, date: day(k.valid_until), count: k.items.reduce((n, i) => n + i.left, 0) }),
                      'package-remind',
                    )
                  : null}
                {running && k.shareable && can(role, 'sharePackage') ? (
                  <Button label={t('prepaid.packages.whoCanUse')} size="sm" variant="secondary" onPress={() => setStep({ kind: 'share', pkg: k })} testID="package-share" />
                ) : null}
              </View>
            ) : null}
          </Card>
        );
      })}

      {b.memberships.length ? <SectionHeader title={t('prepaid.memberships.title')} /> : null}
      {b.memberships.map((m) => (
        <Card key={m.id} variant="outlined" style={styles.card} testID={`customer-membership-${m.name}`}>
          <View style={styles.head}>
            <Text variant="bodyStrong" style={styles.flex}>
              {m.name}
            </Text>
            {membershipPill(m)}
          </View>
          <Text>{[benefit(m), formatMoney(m.monthly_price_minor)].join(' · ')}</Text>
          <Text variant="small" color="textSecondary">
            {[
              m.status === 'active' ? say(t('prepaid.common.renewsOn'), day(m.due_on)) : null,
              m.visits_left !== null ? say(t('prepaid.common.visitsLeft'), String(m.visits_left)) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {m.status === 'active' && (can(role, 'manageBalances') || can(role, 'refund')) ? (
            <View style={styles.actions}>
              {m.state === 'grace'
                ? // In the grace days: was due, pay by the last day (Arafath, 17 Dec).
                  remindButton(
                    t('prepaid.receipt.membershipLate', { membership: m.name, date: day(m.due_on), last: day(shiftBusinessDate(m.due_on, m.grace_days)) }),
                    'membership-remind',
                  )
                : m.due_soon
                  ? remindButton(t('prepaid.receipt.membershipRenews', { membership: m.name, date: day(m.due_on) }), 'membership-remind')
                  : null}
              <Button label={t('prepaid.memberships.cancel')} size="sm" variant="secondary" onPress={() => setStep({ kind: 'cancel', membership: m })} testID="membership-cancel" />
            </View>
          ) : null}
        </Card>
      ))}

      {b.loyalty ? (
        <>
          <SectionHeader title={t('prepaid.loyalty.title')} />
          <Card variant="outlined" style={styles.card} testID="customer-loyalty">
            {b.loyalty.stamps_on ? (
              <Text>
                {t('prepaid.checkout.stampsOf', { have: b.loyalty.stamps, needed: b.loyalty.stamps_needed })}
                {b.loyalty.stamps >= b.loyalty.stamps_needed ? ` · ${t('prepaid.loyalty.rewardReady')}` : ''}
              </Text>
            ) : null}
            {b.loyalty.points_on ? <Text>{t('prepaid.checkout.points', { points: b.loyalty.points })}</Text> : null}
            {can(role, 'adjustLoyalty') ? (
              <View style={styles.actions}>
                {b.loyalty.stamps_on ? (
                  <>
                    <Button label={t('prepaid.loyalty.addStamps')} size="sm" variant="secondary" onPress={() => setStep({ kind: 'loyalty', type: 'stamps', sign: 1 })} testID="stamps-add" />
                    <Button label={t('prepaid.loyalty.takeAwayStamps')} size="sm" variant="ghost" onPress={() => setStep({ kind: 'loyalty', type: 'stamps', sign: -1 })} testID="stamps-take" />
                  </>
                ) : null}
                {b.loyalty.points_on ? (
                  <>
                    <Button label={t('prepaid.loyalty.addPoints')} size="sm" variant="secondary" onPress={() => setStep({ kind: 'loyalty', type: 'points', sign: 1 })} testID="points-add" />
                    <Button label={t('prepaid.loyalty.takeAwayPoints')} size="sm" variant="ghost" onPress={() => setStep({ kind: 'loyalty', type: 'points', sign: -1 })} testID="points-take" />
                  </>
                ) : null}
              </View>
            ) : null}
          </Card>
        </>
      ) : null}
      <PrepaidSteps step={step} customerId={customerId} customerName={customerName} onClose={() => setStep(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  card: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
});
