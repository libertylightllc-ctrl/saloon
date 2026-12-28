import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { CustomerAddresses } from '@/features/home/CustomerAddresses';
import { useTerms } from '@/features/mode/useTerms';
import { CustomerPets } from '@/features/pets/CustomerPets';
import { NoReminders } from '@/features/pets/NoReminders';
import { CustomerPrepaid } from '@/features/prepaid/CustomerPrepaid';
import { isNotClosed } from '@/features/queue/notClosed';
import { NotClosedList } from '@/features/queue/NotClosedCard';
import { saleTitle } from '@/features/sales/saleNumber';
import { branchToday } from '@/lib/branchDay';
import { formatMoney } from '@/lib/money';
import { can, levelOf } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import {
  Button,
  Card,
  EmptyState,
  HeaderBand,
  KpiCard,
  KpiGrid,
  ListRow,
  QueryState,
  Screen,
  SectionHeader,
  StatusPill,
  Text,
} from '@/ui';

import { petNames, useCustomer } from './api';
import { ClientCardScreen } from './ClientCardScreen';
import { NoBillVisits, OldNoShows } from './ClosedVisits';
import { Profile } from './Profile';
import { CustomerBoxes, OldVisits } from './CustomerBoxes';
import { CustomerActions } from './CustomerActions';
import { CustomerFlags } from './CustomerFlags';
import { SendBookingLink } from './SendBookingLink';
import { PhoneRequired, SellPrepaidButtons } from './SellPrepaid';
import { ServiceNotes } from './ServiceNotes';
import { useMemberStatus } from './tags';

/** A customer's page: the book's view (owner, manager, front desk), or a stylist's card for their own client. */
export function CustomerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { role } = useWorkspace();
  return levelOf(role, 'viewCustomers') === 'own' ? <ClientCardScreen id={id} /> : <BookCustomerScreen id={id} />;
}

function BookCustomerScreen({ id }: { id: string }) {
  const { t } = useTranslation();
  const terms = useTerms();
  const dates = useDates();
  const router = useRouter();
  const { business, branch, role, rules } = useWorkspace();
  const query = useCustomer(business.id, id);
  const c = query.data?.customer;
  const member = useMemberStatus(branch.id, [c?.id]).get(c?.id ?? '');
  // Sell Package / Sell Membership without a phone: say so, with Edit (H 28).
  const [needPhone, setNeedPhone] = useState(false);

  return (
    <Screen
      refreshing={query.isRefetching}
      onRefresh={() => void query.refetch()}
      header={
        <HeaderBand
          title={terms.customer}
          onBack
          right={
            c && can(role, 'manageCustomers') ? (
              <Button
                label={t('common.edit')}
                size="sm"
                variant="secondary"
                onPress={() => router.push({ pathname: '/customers/form', params: { id: c.id } })}
                testID="customer-edit"
              />
            ) : undefined
          }
        >
          {c ? <Profile name={c.name} phone={c.phone} number={c.number} member={member} /> : null}
        </HeaderBand>
      }
    >
      <QueryState
        query={query}
        isEmpty={(d) => !d.customer}
        empty={<EmptyState illustration="no-results" message={t('errors.not_found')} />}
      >
        {({ customer: found, sales, open, noBill, noShows, serviceNotes }) => {
          // Still to come is today or later; an earlier one nobody finished is "Not Closed".
          const today = branchToday(business.timezone);
          const old = open.filter((v) => isNotClosed(v, today));
          const coming = open.filter((v) => v.business_date >= today);
          const customer = found!;
          return (
            <View style={styles.body}>
              <KpiGrid>
                <KpiCard icon="users" label={t('customers.visits')} value={String(customer.visit_count)} testID="customer-visits" />
                <KpiCard
                  icon="calendar"
                  label={t('customers.lastVisit')}
                  value={
                    customer.last_visit_at
                      ? dates.at(new Date(customer.last_visit_at), business.timezone, 'd MMM')
                      : '—'
                  }
                />
                <KpiCard icon="alert" label={t('customers.noShowsLabel')} value={String(customer.no_show_count)} testID="customer-no-shows" />
              </KpiGrid>
              {customer.risk_flags.length ? (
                <View style={styles.wrap}>
                  {customer.risk_flags.map((f) => (
                    <StatusPill key={f} tone="warning" label={t(`customers.risk.${f}` as 'customers.risk.allergy')} />
                  ))}
                </View>
              ) : null}
              {can(role, 'manageCustomers') ? <CustomerFlags customerId={customer.id} phone={customer.phone} noShows={customer.no_show_count} /> : null}
              <CustomerPets customerId={customer.id} />
              <NoReminders customer={customer} />
              <CustomerBoxes customer={customer} />
              {customer.preferences || customer.notes ? (
                <Card variant="outlined" style={styles.card}>
                  {customer.preferences ? (
                    <>
                      <Text variant="small" color="textSecondary">
                        {t('customers.fields.preferences')}
                      </Text>
                      <Text>{customer.preferences}</Text>
                    </>
                  ) : null}
                  {customer.notes ? (
                    <>
                      <Text variant="small" color="textSecondary">
                        {t('customers.fields.notes')}
                      </Text>
                      <Text>{customer.notes}</Text>
                    </>
                  ) : null}
                </Card>
              ) : null}
              <View style={styles.actions}>
                {can(role, 'addToQueue') ? (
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
                {can(role, 'addToQueue') ? <SendBookingLink customer={customer} /> : null}
                <SellPrepaidButtons customer={customer} onNeedPhone={() => setNeedPhone(true)} />
              </View>
              {needPhone && !customer.phone ? <PhoneRequired customerId={customer.id} /> : null}
              <CustomerPrepaid customerId={customer.id} customerName={customer.name} phone={customer.phone} />
              {can(role, 'manageCustomers') ? <CustomerAddresses customerId={customer.id} /> : null}
              {old.length > 0 ? (
                <>
                  <SectionHeader title={t('notClosed.heading')} />
                  <NotClosedList items={old} />
                </>
              ) : null}
              <SectionHeader title={t('customers.upcoming')} />
              {coming.length === 0 ? (
                <Text color="textSecondary">{t('customers.noUpcoming')}</Text>
              ) : (
                coming.map((a) => (
                  <ListRow
                    testID="customer-coming"
                    key={a.id}
                    title={[a.pets?.name, a.appointment_services.map((s) => s.name_snapshot).join(' + ') || t('queue.noServices')].filter(Boolean).join(' · ')}
                    meta={[dates.at(new Date(a.scheduled_at), business.timezone, 'EEE d MMM · HH:mm')]}
                    trailing={<StatusPill status={a.status} />}
                  />
                ))
              )}
              {/* Not "No visits yet" when the visits are under "Completed, No Bill" below. */}
              {sales.length > 0 || noBill.length === 0 ? <SectionHeader title={t('customers.history')} /> : null}
              {sales.length === 0 && noBill.length > 0 ? null : sales.length === 0 ? (
                <Text color="textSecondary">{t('customers.noVisits')}</Text>
              ) : (
                sales.map((s) => (
                  <ListRow
                    key={s.id}
                    title={[petNames(s.sale_lines), saleTitle(s, t)].filter(Boolean).join(' · ')}
                    meta={[dates.at(new Date(s.created_at), business.timezone, 'd MMM yyyy · HH:mm')]}
                    trailing={<Text variant="bodyStrong" tabular>{formatMoney(s.total_minor)}</Text>}
                    chevron={can(role, 'viewSales')}
                    onPress={can(role, 'viewSales') ? () => router.push({ pathname: '/sales/[id]', params: { id: s.id } }) : undefined}
                  />
                ))
              )}
              <NoBillVisits visits={noBill} />
              <OldNoShows visits={noShows} />
              <OldVisits customerId={customer.id} enabled={can(role, 'manageCustomers')} />
              <ServiceNotes customerId={customer.id} notes={serviceNotes} canAdd={can(role, 'serviceNotes')} />
              <CustomerActions customer={customer} />
            </View>
          );
        }}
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
