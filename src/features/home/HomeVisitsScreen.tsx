/**
 * Home Visits (Release 4): the day's visits at customers' homes, in order. A stylist sees their own, with the address,
 * Directions, On My Way, Arrived, Done and, when the owner allows it, Take Payment; the front desk sees everyone's.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { branchToday } from '@/lib/branchDay';
import { shiftBusinessDate } from '@/lib/dates';
import { formatMoney, sum } from '@/lib/money';
import { can, levelOf } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import {
  Button,
  Card,
  Chip,
  DateStrip,
  EmptyState,
  HeaderBand,
  Icon,
  QueryState,
  Screen,
  StatusPill,
  Text,
} from '@/ui';

import { useHomeSettings, useHomeVisits, useMyHomeCash, type HomeVisit } from './api';
import { useVisitSteps } from './useVisitSteps';
import { VisitPlace } from './VisitPlace';
import { nextStep } from './visitSteps';

export function HomeVisitsScreen() {
  const { t } = useTranslation();
  const terms = useTerms();
  const router = useRouter();
  const { business, branch, role, rules, employeeId } = useWorkspace();
  const today = branchToday(business.timezone);
  const own = levelOf(role, 'viewQueue') === 'own';
  const ready = useHomeSettings().ready;
  const [date, setDate] = useState(today);
  const [staff, setStaff] = useState<string | null>(null);
  const visits = useHomeVisits(branch.id, date);
  const steps = useVisitSteps();
  const people = [
    ...new Map(
      (visits.data ?? [])
        .filter((v) => v.employee_id)
        .map((v) => [v.employee_id!, v.staff_name ?? '']),
    ),
  ];
  const shows = (v: HomeVisit) => !staff || v.employee_id === staff;

  return (
    <Screen
      refreshing={visits.isRefetching}
      onRefresh={() => void visits.refetch()}
      header={
        <HeaderBand
          title={own ? t('homeVisits.day.mine') : t('homeVisits.day.title')}
          subtitle={branch.name}
          onBack
          right={
            ready && can(role, 'book', rules) ? (
              <Button
                label={t('queue.new')}
                icon="plus"
                size="sm"
                variant="secondary"
                onPress={() =>
                  router.push({
                    pathname: '/appointment/new',
                    params: { kind: 'booking', place: 'home', date },
                  })
                }
                testID="home-visit-new"
              />
            ) : undefined
          }
        />
      }
    >
      <View style={styles.body}>
        {own ? <MyCash branchId={branch.id} employeeId={employeeId} /> : null}
        <DateStrip
          dates={Array.from({ length: 15 }, (_, i) => shiftBusinessDate(today, i - 1))}
          value={date}
          onChange={setDate}
        />
        {!own && people.length > 1 ? (
          <View style={styles.wrap}>
            <Chip label={terms.anyStaff} selected={staff === null} onPress={() => setStaff(null)} />
            {people.map(([id, name]) => (
              <Chip
                key={id}
                label={name}
                selected={staff === id}
                onPress={() => setStaff(staff === id ? null : id)}
                testID={`home-visits-${name}`}
              />
            ))}
          </View>
        ) : null}
        <QueryState
          query={visits}
          isEmpty={(rows) => rows.filter(shows).length === 0}
          empty={<EmptyState illustration="queue-empty" message={t('homeVisits.day.none')} />}
        >
          {(rows) => (
            <View style={styles.list}>
              {rows.filter(shows).map((v) => (
                <VisitCard
                  key={v.id}
                  visit={v}
                  showStaff={!own}
                  busy={steps.busyId === v.id}
                  onStep={(step) => steps.run(v, step)}
                  onPay={() =>
                    router.push({
                      pathname: can(role, 'sell', rules) ? '/sale' : '/home-visits/pay',
                      params: { appointment: v.id },
                    })
                  }
                />
              ))}
            </View>
          )}
        </QueryState>
      </View>
      {steps.sheet}
    </Screen>
  );
}

/** What the stylist holds from home visits until it is handed in at the salon. */
function MyCash({ branchId, employeeId }: { branchId: string; employeeId: string | null }) {
  const { t } = useTranslation();
  const cash = useMyHomeCash(branchId, employeeId).data ?? [];
  if (cash.length === 0) return null;
  return (
    <Card variant="tinted" style={styles.cash} testID="my-home-cash">
      <Icon name="banknote" size={20} />
      <View style={styles.flex}>
        <Text variant="bodyStrong">
          {t('homeVisits.cash.withYou', {
            amount: formatMoney(sum(cash.map((c) => Number(c.amount_minor)))),
          })}
        </Text>
        <Text variant="small" color="textSecondary">
          {t('homeVisits.cash.withYouHint')}
        </Text>
      </View>
    </Card>
  );
}

function VisitCard({
  visit: v,
  showStaff,
  busy,
  onStep,
  onPay,
}: {
  visit: HomeVisit;
  showStaff: boolean;
  busy: boolean;
  onStep: (step: 'on_my_way' | 'arrived' | 'done') => void;
  onPay: () => void;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const dates = useDates();
  const { business } = useWorkspace();
  const at = (iso: string) => dates.at(iso, business.timezone, 'HH:mm');
  const step = nextStep(v);
  const pay = v.can_take_payment && !v.sale_id && v.status === 'in_progress';
  return (
    <Card variant="outlined" style={styles.card} testID={`home-visit-${v.customer_name ?? v.id}`}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="h4">
            {`${at(v.scheduled_at)} · ${v.customer_name ?? t('queue.guest')}`}
          </Text>
          <Text variant="small" color="textSecondary">
            {[
              v.services.map((s) => s.name).join(' + '),
              showStaff ? (v.staff_name ?? terms.anyStaff) : null,
              t('homeVisits.day.travel', { minutes: v.travel_min }),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        {v.status === 'booked' && v.on_my_way_at ? (
          <StatusPill
            tone="info"
            label={t('homeVisits.steps.onTheWay', { time: at(v.on_my_way_at) })}
          />
        ) : (
          <StatusPill status={v.status} />
        )}
      </View>
      <VisitPlace place={v} />
      {v.notes ? <Text variant="small">{v.notes}</Text> : null}
      {v.phone ? (
        <Button
          label={t('homeVisits.day.call')}
          icon="phone"
          size="sm"
          variant="ghost"
          href={`tel:${v.phone}`}
          external
          testID="home-visit-call"
        />
      ) : null}
      {step ? (
        <Button
          label={t(`homeVisits.steps.${step}`)}
          size="md"
          variant={step === 'done' && pay ? 'secondary' : 'primary'}
          loading={busy}
          onPress={() => onStep(step)}
          testID={`home-visit-${step}`}
        />
      ) : null}
      {pay ? (
        <Button
          label={t('homeVisits.steps.pay')}
          size="md"
          onPress={onPay}
          testID="home-visit-pay"
        />
      ) : null}
      {!step && !pay && !v.sale_id && v.status === 'in_progress' ? (
        <Text variant="small" color="textSecondary">
          {t('homeVisits.steps.frontDeskPays')}
        </Text>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  list: { gap: spacing.md },
  card: { gap: spacing.md },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
  cash: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1, gap: 2 },
});
