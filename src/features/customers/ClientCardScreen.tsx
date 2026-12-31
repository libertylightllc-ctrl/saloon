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
  Card,
  HeaderBand,
  ListRow,
  QueryState,
  Screen,
  SectionHeader,
  StatusPill,
  Text,
  type StatusKey,
} from '@/ui';

import { useClientCard } from './api';
import { CareLine, VisitNumbers } from './AtAGlance';
import { NoBillVisits } from './ClosedVisits';
import { CustomerBoxes } from './CustomerBoxes';
import { Profile } from './Profile';
import { QuickTiles } from './QuickTiles';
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
  const { business, branch, role, rules } = useWorkspace();
  const query = useClientCard(business.id, branch.id, id);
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
        <HeaderBand title={terms.customer} onBack />
      }
    >
      <QueryState query={query}>
        {({ customer, service_notes, visits, upcoming, no_bill_visits }) => (
          <View style={styles.body}>
            <Profile name={customer.name} phone={customer.phone} number={number} member={member} />
            <QuickTiles customer={customer} mayBook={can(role, 'book', rules)} />
            <CareLine avoid={customer.avoid_products} allergies={customer.allergies} flags={customer.risk_flags} />
            <VisitNumbers visits={customer.visit_count} last={customer.last_visit_at} />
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
  card: { gap: spacing.xs },
});
