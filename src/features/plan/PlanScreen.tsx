import { useLocalSearchParams, useRouter } from 'expo-router';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { ConfirmEmailPlanNote, useEmailConfirmation } from '@/features/auth/ConfirmEmail';
import { useWorkspace } from '@/features/auth/session';
import { countryInText, isUae, OTHER_COUNTRY } from '@/lib/countries';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { semantic, spacing } from '@/theme';
import { Button, Card, FormError, HeaderBand, Icon, QueryState, Screen, StatusPill, Text, TextField, useToast, type IconName } from '@/ui';

import { showsBilling, showsPlans, startsAfterFree, useIsPlatformAdmin, usePlanStatus, useRequestPlan, type PlanStatus } from './api';
import { BranchBill, type PlanMonths } from './BranchBill';
import { payOptions, useCardPrice } from './cardApi';
import { HowToPay } from './HowToPay';
import { InvoicesCard } from './InvoicesCard';
import { usePlanOffers } from './offersApi';
import { CardReturn, PayByCard } from './PayByCard';
import { PilotCodeCard } from './PilotCodeCard';
import { PlanChooser, usePlanChoice } from './PlanChooser';
import { PlanPhone } from './PlanPhone';
import { RequestWaiting } from './RequestWaiting';
import { canOfferPlans } from './storePolicy';

/**
 * The line under the plan's name. While billing is off or the salon is free, only a note: "Pilot salon · free until
 * 24 Jan 2027", "Free until …", free for good, or "Free for now". With billing on: paid until, or the free time ended.
 */
function statusLine(p: PlanStatus, t: TFunction, day: (d: string) => string) {
  if (!showsBilling(p)) {
    if (p.access_type === 'comp') return t('plan.access.comp');
    if (p.paid && p.paid_until) return t('plan.paidUntil', { date: day(p.paid_until) });
    if (p.free && p.free_until) return t(p.access_type === 'pilot' ? 'plan.access.pilot' : 'plan.access.free', { date: day(p.free_until) });
    return t('plan.access.now');
  }
  if (p.paid && p.paid_until && p.grace_until) return t(p.active ? 'plan.grace.line' : 'plan.grace.ended', { date: day(p.grace_until) });
  if (p.paid && p.paid_until) return t('plan.paidUntil', { date: day(p.paid_until) });
  if (p.free_until && canOfferPlans) return t('plan.free.ended', { date: day(p.free_until) });
  return t(canOfferPlans ? 'plan.notActiveBody' : 'plan.store.inactiveBody');
}
const INCLUDED: { key: string; icon: IconName }[] = [
  { key: 'queue', icon: 'users' },
  { key: 'sale', icon: 'receipt' },
  { key: 'money', icon: 'banknote' },
  { key: 'people', icon: 'clock' },
  { key: 'compliance', icon: 'shield' },
  { key: 'books', icon: 'chart' },
];

/** Plan & billing: the salon's access, and (billing on; in the free time too, not when free for good) the plans and how to pay. */
export function PlanScreen() {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const toast = useToast();
  const { business, role } = useWorkspace();
  const plan = usePlanStatus(business.id);
  const request = useRequestPlan(business.id);
  const { unconfirmed } = useEmailConfirmation();
  const [months, setMonths] = useState<PlanMonths>(1);
  const [note, setNote] = useState('');
  const owner = can(role, 'requestPlan') && canOfferPlans;
  const uae = isUae(business.country_code);
  // Starter, Advanced and Team (22 Dec 2026), once they are sold; before that, the one plan below.
  const newPlans = Boolean(plan.data?.new_plans);
  const offers = usePlanOffers(business.id, newPlans && owner && Boolean(plan.data && showsPlans(plan.data))).data;
  const { choice, months: length, setMonths: setLength, setPlan } = usePlanChoice(offers);
  const admin = useIsPlatformAdmin().data === true;
  const pay = payOptions(useCardPrice().data, admin);
  const router = useRouter();
  // Back from Creem's checkout: saloqo.com/plan?paid=<the card payment>.
  const { paid } = useLocalSearchParams<{ paid?: string }>();
  const paidId = typeof paid === 'string' && /^[0-9a-f-]{36}$/.test(paid) ? paid : null;

  return (
    <Screen
      refreshing={plan.isRefetching}
      onRefresh={() => void plan.refetch()}
      header={<HeaderBand title={t('plan.title')} subtitle={t('plan.subtitle')} onBack />}
    >
      <QueryState query={plan}>
        {(p) => {
          const billing = showsPlans(p) && canOfferPlans;
          // Paid for in the free time: which plan it is, and that it begins after the last free day.
          const waiting = offers?.plan && !p.next_plan ? startsAfterFree(p) : null;
          const phoneNeeded = offers?.phone && offers.phone !== 'ok' ? offers.phone : null;
          // With the new plans on: a plan is picked, it can be paid today, and the mobile is there when it is needed.
          const canPay = !newPlans || Boolean(choice && !choice.offer.problem && !phoneNeeded);
          const pill = p.free ? (p.access_type === 'pilot' ? 'plan.free.pilotPill' : 'plan.free.pill') : p.active ? 'plan.active' : 'plan.inactive';
          return (
          <View style={styles.body}>
            <Card variant="outlined" style={styles.card} testID="plan-status">
              <View style={styles.row}>
                <Text variant="h3" style={styles.flex}>
                  {p.plan ? t(`plan.names.${p.plan}`) : t('plan.name')}
                </Text>
                <StatusPill status={p.active ? 'valid' : 'expired'} label={t(pill)} />
              </View>
              <Text color="textSecondary" testID="plan-status-line">
                {statusLine(p, t, (d) => dates.day(d, 'd MMMM yyyy'))}
              </Text>
              {waiting ? (
                <Text testID="plan-waiting">
                  {t('plan.choose.starts', { plan: t(`plan.names.${offers!.plan!}`), date: dates.day(waiting, 'd MMMM yyyy') })}
                </Text>
              ) : null}
              {p.next_plan && p.next_from ? (
                <Text testID="plan-next">
                  {t('plan.choose.starts', { plan: t(`plan.names.${p.next_plan}`), date: dates.day(p.next_from, 'd MMMM yyyy') })}
                </Text>
              ) : null}
              {billing && !newPlans ? <BranchBill plan={p} months={months} onMonths={setMonths} /> : null}
              {billing && !newPlans ? (
              <View style={styles.list}>
                {INCLUDED.map((i) => (
                  <View key={i.key} style={styles.row}>
                    <Icon name={i.icon} size={18} color={semantic.success.main} />
                    <Text style={styles.flex}>
                      {t(`plan.included.${i.key}${uae && (i.key === 'people' || i.key === 'compliance') ? 'Uae' : ''}` as 'plan.included.queue')}
                    </Text>
                  </View>
                ))}
              </View>
              ) : null}
            </Card>

            {owner && paidId ? <CardReturn businessId={business.id} paymentId={paidId} /> : null}
            {owner && billing ? (
              <Card variant="outlined" style={styles.card}>
                <Text variant="h4">{t(p.paid ? 'plan.extendTitle' : 'plan.requestTitle')}</Text>
              </Card>
            ) : null}
            {owner && billing && offers ? (
              <PlanChooser offers={offers} choice={choice} months={length} onMonths={setLength} onPlan={setPlan} />
            ) : null}
            {/* Whose prices these are (owner, 31 Dec 2026). */}
            {owner && billing && offers?.price_country && offers.price_country !== OTHER_COUNTRY ? (
              <Text variant="small" color="textSecondary" testID="plan-country">
                {t('auth.landing.plans.forCountry', { country: countryInText(offers.price_country, i18n.language) })}
              </Text>
            ) : null}
            {/* Some prices need the owner's mobile from the salon's country: asked here, not after "Pay". */}
            {owner && billing && phoneNeeded ? (
              <PlanPhone businessId={business.id} country={offers!.price_country} state={phoneNeeded} />
            ) : null}
            {/* A waiting request, billing on or off (final brief E3): it says so, and there is nothing to send again. */}
            {owner ? <RequestWaiting plan={p} timeZone={business.timezone} /> : null}
            {/* A plan needs a confirmed address (owner's fix list C2): why the buttons below are off. */}
            {owner && billing ? <ConfirmEmailPlanNote /> : null}
            {/* By card: paid and switched on at once. */}
            {owner && billing && canPay ? (
              <PayByCard businessId={business.id} plan={p} months={newPlans ? length : months} admin={admin} choice={choice} />
            ) : null}
            {/* Neither way to pay is on: ask us (brief 5.3). */}
            {owner && billing && pay.contact ? (
              <Card variant="outlined" style={styles.card} testID="plan-contact">
                <Text color="textSecondary">{t('plan.contactToBuy')}</Text>
                <Button label={t('support.contactTitle')} icon="messageCircle" variant="outline" onPress={() => router.push('/support')} />
              </Card>
            ) : null}
            {/* By bank transfer or a card link, once switched on (brief 5.3): pay first, then tell us (the request below).
                One request at a time: while it waits, the card above says so and there is nothing to send again. */}
            {owner && billing && canPay && pay.bank ? <HowToPay code={business.code} /> : null}
            {owner && billing && canPay && pay.bank && !p.requested_at ? (
              <Card variant="outlined" style={styles.card}>
                <TextField label={t('plan.note')} placeholder={t('plan.notePlaceholder')} value={note} onChangeText={setNote} testID="plan-note" />
                <FormError error={request.error} />
                <Button
                  label={t(p.paid ? 'plan.extendAction' : 'plan.requestAction')}
                  loading={request.isPending}
                  disabled={unconfirmed}
                  onPress={() =>
                    request.mutate(choice ? { months: length, note, plan: choice.plan } : { months, note }, { onSuccess: () => { setNote(''); toast(t('plan.requestSent')); } })
                  }
                  testID="plan-request"
                />
              </Card>
            ) : null}
            {/* Each plan payment's invoice (console Part 2.2). */}
            {can(role, 'viewPlan') ? <InvoicesCard businessId={business.id} /> : null}
            {/* A pilot code, for an owner whose salon is not a pilot salon or free for good. */}
            {can(role, 'requestPlan') && p.access_type !== 'pilot' && p.access_type !== 'comp' ? <PilotCodeCard businessId={business.id} /> : null}
          </View>
          );
        }}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  card: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  list: { gap: spacing.sm },
});
