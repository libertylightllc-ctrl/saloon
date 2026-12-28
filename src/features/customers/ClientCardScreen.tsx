import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { CustomerPets } from '@/features/pets/CustomerPets';
import { useCustomerBalances } from '@/features/prepaid/balances';
import { NotClosedList } from '@/features/queue/NotClosedCard';
import { useNotClosed } from '@/features/queue/useNotClosed';
import { saleTitle } from '@/features/sales/saleNumber';
import { branchDay, branchToday } from '@/lib/branchDay';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import {
  Button,
  Card,
  HeaderBand,
  KpiCard,
  KpiGrid,
  ListRow,
  QueryState,
  Screen,
  SectionHeader,
  StatusPill,
  Text,
  type StatusKey,
} from '@/ui';

import { useClientCard } from './api';
import { NoBillVisits } from './ClosedVisits';
import { CustomerBoxes } from './CustomerBoxes';
import { Profile } from './Profile';
import { ServiceNotes } from './ServiceNotes';
import { useMemberStatus } from './tags';

/**
 * A stylist's own client (B2): name, phone when the owner allows, preferences and warnings, service notes (they add
 * them), their own visits and bookings with the client. Not the front desk's private notes or other stylists' visits.
 */
export function ClientCardScreen({ id }: { id: string }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const dates = useDates();
  const router = useRouter();
  const { business, branch, role, rules } = useWorkspace();
  const query = useClientCard(business.id, branch.id, id);
  const c = query.data?.customer;
  // The customer number (H 27): client_card has none, so it is read from her balances (any login that sees customers).
  const number = useCustomerBalances(business.id, branch.id, id).data?.number ?? null;
  const member = useMemberStatus(branch.id, [id]).get(id);
  // Still to come is today or later; an earlier one nobody finished is "Not Closed", for who may close it.
  const today = branchToday(business.timezone);
  const coming = <T extends { scheduled_at: string }>(all: readonly T[]) => all.filter((a) => branchDay(a.scheduled_at, business.timezone) >= today);
  const old = useNotClosed().filter((a) => a.customer_id === id);

  return (
    <Screen
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      header={
        <HeaderBand title={terms.customer} onBack>
          {c ? <Profile name={c.name} phone={c.phone} number={number} member={member} /> : null}
        </HeaderBand>
      }
    >
      <QueryState query={query}>
        {({ customer, service_notes, visits, upcoming, no_bill_visits }) => (
          <View style={styles.body}>
            <KpiGrid>
              <KpiCard icon="users" label={t('customers.visits')} value={String(customer.visit_count)} testID="customer-visits" />
              <KpiCard
                icon="calendar"
                label={t('customers.lastVisit')}
                value={customer.last_visit_at ? dates.at(new Date(customer.last_visit_at), business.timezone, 'd MMM') : '—'}
              />
            </KpiGrid>
            {customer.risk_flags.length ? (
              <View style={styles.wrap}>
                {customer.risk_flags.map((f) => (
                  <StatusPill key={f} tone="warning" label={t(`customers.risk.${f}` as 'customers.risk.allergy')} />
                ))}
              </View>
            ) : null}
            <CustomerPets customerId={customer.id} />
            <CustomerBoxes customer={customer} />
            {customer.preferences ? (
              <Card variant="outlined" style={styles.card}>
                <Text variant="small" color="textSecondary">
                  {t('customers.fields.preferences')}
                </Text>
                <Text>{customer.preferences}</Text>
              </Card>
            ) : null}
            <View style={styles.actions}>
              {can(role, 'book', rules) ? (
                <Button
                  label={t('customers.book')}
                  icon="calendarPlus"
                  variant="secondary"
                  size="md"
                  onPress={() =>
                    router.push({
                      pathname: '/appointment/new',
                      params: { kind: 'booking', customer: customer.id, customerName: customer.name },
                    })
                  }
                />
              ) : null}
              {can(role, 'sell', rules) ? (
                <Button
                  label={t('home.quick.newSale')}
                  icon="receipt"
                  size="md"
                  onPress={() => router.push({ pathname: '/sale', params: { customer: customer.id, customerName: customer.name } })}
                />
              ) : null}
            </View>
            {old.length > 0 ? (
              <>
                <SectionHeader title={t('notClosed.heading')} />
                <NotClosedList items={old} />
              </>
            ) : null}
            <SectionHeader title={t('customers.upcomingWithYou')} />
            {coming(upcoming).length === 0 ? (
              <Text color="textSecondary">{t('customers.noUpcoming')}</Text>
            ) : (
              coming(upcoming).map((a) => (
                <ListRow
                  key={a.id}
                  title={[a.pet, dates.at(new Date(a.scheduled_at), business.timezone, 'EEE d MMM · HH:mm')].filter(Boolean).join(' · ')}
                  trailing={<StatusPill status={a.status as StatusKey} />}
                />
              ))
            )}
            <ServiceNotes customerId={customer.id} notes={service_notes} canAdd={can(role, 'serviceNotes')} />
            {visits.length > 0 || !no_bill_visits?.length ? <SectionHeader title={t('customers.visitsWithYou')} /> : null}
            {visits.length === 0 && no_bill_visits?.length ? null : visits.length === 0 ? (
              <Text color="textSecondary">{t('customers.noVisits')}</Text>
            ) : (
              visits.map((v) => (
                <ListRow
                  key={v.id}
                  title={[v.pets?.join(', '), (v.services ?? []).join(' + ') || saleTitle(v, t)].filter(Boolean).join(' · ')}
                  meta={[dates.at(new Date(v.created_at), business.timezone, 'd MMM yyyy · HH:mm')]}
                  badges={
                    v.status !== 'completed' ? (
                      <StatusPill status="reversed" label={t(`sales.status.${v.status}` as 'sales.status.completed')} />
                    ) : undefined
                  }
                />
              ))
            )}
            <NoBillVisits visits={no_bill_visits ?? []} />
          </View>
        )}
      </QueryState>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  card: { gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
});
