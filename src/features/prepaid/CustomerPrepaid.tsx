/**
 * The customer page (Release 3): their packages (shared ones too), memberships, stamps and points, with what is left,
 * and the steps the login may take: refund unused sessions, extend, who can use it, cancel a membership, stamps or
 * points by hand. Each step is a sheet (PrepaidSteps.tsx); the database decides and logs.
 * Release 3.1 (parts E and H 29–32): cards with bars ("9 of 10 left") and status badges, past ones folded under
 * History; each membership's details, Pause and the minimum months; the card link (CustomerCardPanel) once, under the
 * packages and memberships or else under loyalty; her gift card balance and the gift cards bought for others.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useCustomerCardLink } from '@/features/card/api';
import { CustomerCardPanel } from '@/features/card/CustomerCardPanel';
import { useLocked } from '@/features/plan/locks';
import { waNumber } from '@/features/sales/whatsappText';
import { dialCodeOf } from '@/lib/countries';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { labelled } from '@/lib/punctuation';
import { spacing } from '@/theme';
import { Button, Card, SectionHeader, Text } from '@/ui';

import { useCustomerBalances } from './balances';
import { GiftsBought } from './member/GiftsBought';
import { membershipCurrent, packageCurrent } from './member/look';
import { MembershipCard } from './member/MembershipCard';
import { PackageCard } from './member/PackageCard';
import { PrepaidSteps, type PrepaidStep } from './PrepaidSteps';

export function CustomerPrepaid({
  customerId,
  customerName,
  phone,
}: {
  customerId: string;
  customerName: string;
  phone: string | null;
}) {
  const locked = useLocked()('loyalty');
  const { t, i18n } = useTranslation();
  const { business, branch, role } = useWorkspace();
  const balances = useCustomerBalances(business.id, branch.id, customerId);
  const [step, setStep] = useState<PrepaidStep | null>(null);
  const [history, setHistory] = useState(false);
  const b = balances.data;
  // The card panel's own request (shared), asked only where the panel goes (it makes the link on first use), so the
  // Card Link heading shows only with the panel under it.
  const cardWanted = !!b && (b.packages.some(packageCurrent) || b.memberships.some(membershipCurrent) || !!b.loyalty);
  const cardLink = useCustomerCardLink(
    branch.id,
    customerId,
    cardWanted && can(role, 'manageCustomers'),
  );
  const gifts = b?.gifts_bought ?? [];
  if (
    !b ||
    (!b.packages.length &&
      !b.memberships.length &&
      !b.loyalty &&
      !(b.gift_card_minor > 0) &&
      !gifts.length)
  )
    return null;
  // The reminder (package ending within 14 days, membership due within 7): a WhatsApp message from the salon's phone.
  const remind = (text: string, testID: string) =>
    phone ? (
      <Button
        label={t('home.tomorrow.send')}
        icon="messageCircle"
        size="sm"
        variant="secondary"
        onPress={() =>
          void Linking.openURL(
            `https://wa.me/${waNumber(phone, dialCodeOf(business.country_code))}?text=${encodeURIComponent(text)}`,
          )
        }
        testID={testID}
      />
    ) : null;

  const packages = b.packages.filter(packageCurrent);
  const memberships = b.memberships.filter(membershipCurrent);
  const pastPackages = b.packages.filter((k) => !packageCurrent(k));
  const pastMemberships = b.memberships.filter((m) => !membershipCurrent(m));
  const past = pastPackages.length + pastMemberships.length;
  const packageCard = (k: (typeof b.packages)[number]) => (
    <PackageCard key={k.id} k={k} customerId={customerId} onStep={setStep} remind={remind} />
  );
  const membershipCard = (m: (typeof b.memberships)[number]) => (
    <MembershipCard key={m.id} m={m} onStep={setStep} remind={remind} />
  );
  // The card link, once: under what she holds, or under loyalty when she holds nothing.
  const cardArea = cardLink.data ? (
    <>
      <SectionHeader title={t('prepaid.member.cardLink')} />
      <CustomerCardPanel
        customerId={customerId}
        customerName={customerName}
        phone={phone}
        language={b.language ?? null}
      />
    </>
  ) : null;

  return (
    <View style={styles.body} testID="customer-prepaid">
      {b.gift_card_minor > 0 ? (
        <Card variant="outlined" style={styles.card} testID="customer-gift-balance">
          <Text variant="bodyStrong" tabular>
            {labelled(
              t('giftCards.customerBalance'),
              formatMoney(b.gift_card_minor),
              i18n.language,
            )}
          </Text>
        </Card>
      ) : null}
      <GiftsBought gifts={gifts} />
      {packages.length ? <SectionHeader title={t('prepaid.packages.title')} /> : null}
      {packages.map(packageCard)}
      {memberships.length ? <SectionHeader title={t('prepaid.memberships.title')} /> : null}
      {memberships.map(membershipCard)}
      {packages.length || memberships.length ? cardArea : null}

      {b.loyalty ? (
        <>
          <SectionHeader title={t('prepaid.loyalty.title')} />
          <Card variant="outlined" style={styles.card} testID="customer-loyalty">
            {b.loyalty.stamps_on ? (
              <Text>
                {t('prepaid.checkout.stampsOf', {
                  have: b.loyalty.stamps,
                  needed: b.loyalty.stamps_needed,
                })}
                {b.loyalty.stamps >= b.loyalty.stamps_needed
                  ? ` · ${t('prepaid.loyalty.rewardReady')}`
                  : ''}
              </Text>
            ) : null}
            {b.loyalty.points_on ? (
              <Text>{t('prepaid.checkout.points', { points: b.loyalty.points })}</Text>
            ) : null}
            {can(role, 'adjustLoyalty') && !locked ? (
              <LoyaltyButtons
                stamps={b.loyalty.stamps_on}
                points={b.loyalty.points_on}
                onStep={setStep}
              />
            ) : null}
          </Card>
          {packages.length || memberships.length ? null : cardArea}
        </>
      ) : null}

      {past ? (
        <View style={styles.actions}>
          <Button
            label={t('prepaid.common.historyCount', { count: past })}
            icon={history ? undefined : 'chevronDown'}
            size="sm"
            variant="ghost"
            onPress={() => setHistory(!history)}
            testID="prepaid-history"
          />
        </View>
      ) : null}
      {history ? (
        <>
          {pastPackages.map(packageCard)}
          {pastMemberships.map(membershipCard)}
        </>
      ) : null}
      <PrepaidSteps
        step={step}
        customerId={customerId}
        customerName={customerName}
        onClose={() => setStep(null)}
      />
    </View>
  );
}

function LoyaltyButtons({
  stamps,
  points,
  onStep,
}: {
  stamps: boolean;
  points: boolean;
  onStep: (step: PrepaidStep) => void;
}) {
  const { t } = useTranslation();
  const button = (type: 'stamps' | 'points', sign: 1 | -1, testID: string) => (
    <Button
      label={t(
        `prepaid.loyalty.${sign > 0 ? 'add' : 'takeAway'}${type === 'stamps' ? 'Stamps' : 'Points'}`,
      )}
      size="sm"
      variant={sign > 0 ? 'secondary' : 'ghost'}
      onPress={() => onStep({ kind: 'loyalty', type, sign })}
      testID={testID}
    />
  );
  return (
    <View style={styles.actions}>
      {stamps ? button('stamps', 1, 'stamps-add') : null}
      {stamps ? button('stamps', -1, 'stamps-take') : null}
      {points ? button('points', 1, 'points-add') : null}
      {points ? button('points', -1, 'points-take') : null}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
  card: { gap: spacing.xs },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: spacing.xs },
});
