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
  ListRow,
  QueryState,
  Screen,
  SectionHeader,
  StatusPill,
  Text,
} from '@/ui';

import { petNames, visitWork, useCustomer } from './api';
import { CareLine, VisitNumbers } from './AtAGlance';
import { ClientCardScreen } from './ClientCardScreen';
import { NoBillVisits, OldNoShows } from './ClosedVisits';
import { Profile } from './Profile';
import { QuickTiles } from './QuickTiles';
import { CustomerBoxes, OldVisits } from './CustomerBoxes';
import { CustomerActions } from './CustomerActions';
import { CustomerFlags } from './CustomerFlags';
import { maySetFlags, MISSED_ENOUGH, useCustomerFlags } from './flags';
import { FlagBadges } from './FlagBadges';
import { Fold } from './Fold';
import { OffersCard } from './OffersCard';
import { OldAllergy } from './OldAllergy';
import { bookingSlug, SendBookingLink } from './SendBookingLink';
import { PhoneRequired, SellPrepaidButtons, usePrepaidOnSale } from './SellPrepaid';
import { ServiceNotes } from './ServiceNotes';
import { useMemberStatus } from './tags';

/** How many visits show before Show All. */
const FIRST_VISITS = 3;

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
  const { business, branch, role } = useWorkspace();
  const query = useCustomer(business.id, id);
  const c = query.data?.customer;
  const member = useMemberStatus(branch.id, [c?.id]).get(c?.id ?? '');
  const flags = useCustomerFlags(branch.id, [c?.id]);
  const onSale = usePrepaidOnSale();
  const [allVisits, setAllVisits] = useState(false);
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
        />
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
          const flagged = flags.get(customer.id) ?? [];
          return (
            <View style={styles.body}>
              <Profile name={customer.name} phone={customer.phone} number={customer.number} member={member} />
              <QuickTiles customer={customer} mayBook={can(role, 'addToQueue')} />
              <CareLine avoid={customer.avoid_products} allergies={customer.allergies} flags={customer.risk_flags} />
              {can(role, 'manageCustomers') ? <OldAllergy customer={customer} /> : null}
              <VisitNumbers visits={customer.visit_count} last={customer.last_visit_at} noShows={customer.no_show_count} />
              {can(role, 'manageCustomers') && flagged.length ? (
                <View style={styles.actions}>
                  <FlagBadges flags={flagged} />
                </View>
              ) : null}
              <CustomerPets customerId={customer.id} />
              <CustomerPrepaid customerId={customer.id} customerName={customer.name} phone={customer.phone} />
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
              {sales.length > 0 || noBill.length === 0 ? (
                <SectionHeader
                  title={t('customers.history')}
                  actionLabel={sales.length > FIRST_VISITS && !allVisits ? t('customers.showAll') : undefined}
                  onAction={() => setAllVisits(true)}
                />
              ) : null}
              {sales.length === 0 && noBill.length > 0 ? null : sales.length === 0 ? (
                <Text color="textSecondary">{t('customers.noVisits')}</Text>
              ) : (
                (allVisits ? sales : sales.slice(0, FIRST_VISITS)).map((s) => (
                  <ListRow
                    key={s.id}
                    testID="customer-visit"
                    title={[petNames(s.sale_lines), visitWork(s.sale_lines) || saleTitle(s, t)].filter(Boolean).join(' · ')}
                    meta={[[dates.at(new Date(s.created_at), business.timezone, 'd MMM yyyy · HH:mm'), visitWork(s.sale_lines) ? saleTitle(s, t) : ''].filter(Boolean).join(' · ')]}
                    trailing={<Text variant="bodyStrong" tabular>{formatMoney(s.total_minor)}</Text>}
                    chevron={can(role, 'viewSales')}
                    onPress={can(role, 'viewSales') ? () => router.push({ pathname: '/sales/[id]', params: { id: s.id } }) : undefined}
                  />
                ))
              )}
              <NoBillVisits visits={noBill} />
              {/* Open by itself when a flag is set or suggested, so its reason is seen. Not there when it would be empty. */}
              {maySetFlags(role) || (can(role, 'manageCustomers') && flagged.length) || onSale.packages || onSale.memberships || (can(role, 'addToQueue') && bookingSlug(branch)) ? (
                <Fold title={t('customers.selling')} testID="customer-selling" startOpen={flagged.length > 0 || customer.no_show_count >= MISSED_ENOUGH}>
                  <View style={styles.actions}>
                    <SellPrepaidButtons customer={customer} onNeedPhone={() => setNeedPhone(true)} />
                    {can(role, 'addToQueue') ? <SendBookingLink customer={customer} /> : null}
                  </View>
                  {needPhone && !customer.phone ? <PhoneRequired customerId={customer.id} /> : null}
                  {can(role, 'manageCustomers') ? <CustomerFlags customerId={customer.id} phone={customer.phone} noShows={customer.no_show_count} /> : null}
                </Fold>
              ) : null}
              <NoReminders customer={customer} />
              {can(role, 'manageCustomers') ? <OffersCard customer={customer} /> : null}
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
              {can(role, 'manageCustomers') ? <CustomerAddresses customerId={customer.id} /> : null}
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
  card: { gap: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.md, flexWrap: 'wrap' },
});
