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
import { DriverSheet } from './DriverSheet';
import { alsoDone, trips, type HomeTrip } from './trips';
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
  // Release 6B: a pet salon's van, one person for every pet of the visit.
  const pets = branch.mode === 'pets';
  const [driverOf, setDriverOf] = useState<HomeVisit | null>(null);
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
        {ready && can(role, 'book', rules) ? (
          <Button
            label={t('queue.newBooking')}
            icon="plus"
            size="md"
            variant="secondary"
            onPress={() =>
              router.push({
                pathname: '/appointment/new',
                params: { kind: 'booking', place: 'home', date },
              })
            }
            testID="home-visit-new"
          />
        ) : null}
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
          empty={<EmptyState illustration="queue-empty" icon="home" message={t('homeVisits.day.none')} hint={t('emptyHint.homeVisits')} />}
        >
          {(rows) => (
            <View style={styles.list}>
              {trips(rows.filter(shows)).map((trip) => (
                <VisitCard
                  key={trip.key}
                  trip={trip}
                  showStaff={!own}
                  busy={steps.busyId === trip.lead.id}
                  onStep={(step) => steps.run(trip.lead, step, step === 'done' ? alsoDone(trip) : [])}
                  onDriver={pets && !own && can(role, 'book', rules) ? () => setDriverOf(trip.lead) : undefined}
                  onPay={() =>
                    router.push({
                      pathname: can(role, 'sell', rules) ? '/sale' : '/home-visits/pay',
                      params: { appointment: trip.lead.id },
                    })
                  }
                />
              ))}
            </View>
          )}
        </QueryState>
      </View>
      {steps.sheet}
      <DriverSheet visit={driverOf} onClose={() => setDriverOf(null)} />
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
  trip,
  showStaff,
  busy,
  onStep,
  onPay,
  onDriver,
}: {
  trip: HomeTrip;
  showStaff: boolean;
  busy: boolean;
  onStep: (step: 'on_my_way' | 'arrived' | 'done') => void;
  onPay: () => void;
  /** Another person goes there. */
  onDriver?: () => void;
}) {
  const { t } = useTranslation();
  const terms = useTerms();
  const dates = useDates();
  const { business } = useWorkspace();
  const at = (iso: string) => dates.at(iso, business.timezone, 'HH:mm');
  const v = trip.lead;
  const step = nextStep(v);
  const pay = v.can_take_payment && !v.sale_id && v.status === 'in_progress';
  // Each pet with its own services ("Milo: Full Groom"); a visit without pets, the services alone.
  const work = trip.visits.map((x) => [x.pet?.name, x.services.map((s) => s.name).join(' + ')].filter(Boolean).join(': '));
  return (
    <Card variant="outlined" style={styles.card} testID={`home-visit-${v.customer_name ?? v.id}`}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text variant="h4">
            {`${at(trip.startsAt)} · ${v.customer_name ?? t('queue.guest')}`}
          </Text>
          <Text variant="small" color="textSecondary">
            {[
              work.length === 1 ? work[0] : t('pets.van.pets', { n: work.length }),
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
      {work.length > 1
        ? work.map((line) => (
            <Text key={line} testID="home-visit-pet">
              {line}
            </Text>
          ))
        : null}
      <VisitPlace place={{ ...v, fee_minor: trip.fee }} />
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
      {onDriver && (v.status === 'booked' || v.status === 'waiting') ? (
        <Button label={t('pets.van.change')} icon="users" size="sm" variant="outline" onPress={onDriver} testID="home-visit-driver" />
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
