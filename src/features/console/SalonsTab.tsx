import { useMutation } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useAdminSalons, type AdminSalon, type PlanKey } from '@/features/plan/api';
import { countryName } from '@/lib/countries';
import { isCurrency } from '@/lib/currencies';
import { shareCsv } from '@/lib/exportFile';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { isMode, spacing } from '@/theme';
import { BottomSheet, Button, Chip, EmptyState, FormError, ListRow, PillTabs, QueryState, SearchBar, StatusPill, Text } from '@/ui';

import { accessLabel } from './AccessForm';
import { useBillingSettings, useSalonDuplicates, useSalonStats, useTestSalons } from './api';
import { otherSalons } from './duplicates';
import { reportingCurrency, showTotal } from './fx';
import { useFxRates } from './overviewApi';
import { inFilter, SALON_FILTERS, type SalonFilter } from './salonFilter';
import { otherCardCountry, planCounts, useSalonPlans } from './plansApi';
import { SalonSheet } from './SalonSheet';
import { revenueIn, SALON_SORTS, salonCsv, sortSalons, type SalonSort } from './salonSort';
// Salons drawn at a time: hundreds of rows at once made the tab slow (owner's fix list #12). Search covers them all.
const PAGE = 50;
const PLAN_ORDER: readonly PlanKey[] = ['starter', 'advanced', 'team', 'existing'];
const NO_TESTS: ReadonlySet<string> = new Set();
/** The pill's colour for each status: running green or amber, over grey-red. */
const TONE = { paid: 'valid', comp: 'valid', free: 'due_soon', pilot: 'due_soon', ended: 'expired', closed: 'expired' } as const;

/** Why a salon was closed and by whom (owner's brief A6): the reason typed and the platform owner, or that the owner
 *  deleted their account. */
function closedLine(s: AdminSalon, t: TFunction): string | null {
  if (s.close_note) return [s.close_note, s.closed_by_name ? t('console.salons.closedBy', { name: s.closed_by_name }) : null].filter(Boolean).join(' · ');
  return s.owner_deleted_at ? t('console.salons.closedOwnerDeleted') : null;
}

/**
 * Every salon: owner, plan and request, and what it does — staff, customers, sales, last activity. A status filter
 * (All, Paid, Free, Pilot, Ended, Closed, Test) works with the search; each pill counts its salons.
 */
export function SalonsTab({
  onHistory,
  startFilter = 'all',
  startSalon,
}: {
  onHistory: (salon: { id: string; name: string }) => void;
  /** The group to open on (Overview → "7 ended …" opens the ended ones). */
  startFilter?: SalonFilter;
  /** A salon's code to find and open (the Overview's lists: Extend, a salon at risk). */
  startSalon?: string;
}) {
  const { t, i18n } = useTranslation();
  const dates = useDates();
  const salons = useAdminSalons();
  const stats = useSalonStats();
  const duplicates = useSalonDuplicates();
  const tests = useTestSalons();
  const plans = useSalonPlans();
  const billing = useBillingSettings();
  // While billing is off an ended salon still works (owner's brief A7).
  const billingOff = billing.data ? !billing.data.billing_enabled : false;
  const [open, setOpen] = useState<AdminSalon | null>(null);
  const [search, setSearch] = useState(startSalon ?? '');
  const [filter, setFilter] = useState<SalonFilter>(startFilter);
  // The salon the Overview asked for is open once the list has loaded, until its sheet is closed.
  const [askedDone, setAskedDone] = useState(false);
  const asked = startSalon && !askedDone ? (salons.data?.find((s) => s.code === startSalon) ?? null) : null;
  const current = open ?? asked;
  const close = () => {
    setOpen(null);
    setAskedDone(true);
  };
  const [shown, setShown] = useState(PAGE);
  const [sort, setSort] = useState<SalonSort>('requests');
  // Revenue in the reporting currency, converted at the day's rate (C1).
  const fx = useFxRates();
  const to = reportingCurrency(fx.data ?? { reporting_currency: 'USD' });
  const revenue = (s: AdminSalon) => revenueIn(s, to, fx.data?.rates ?? {}).minor;
  const planName = (k: PlanKey) => t(k === 'existing' ? 'console.plansCard.existing' : `plan.names.${k}`);
  const exportCsv = useMutation({
    mutationFn: (list: AdminSalon[]) =>
      shareCsv(
        `salons-${filter}`,
        salonCsv(list, {
          status: (s) => t(`console.salons.status.${s.status}`),
          test: (s) => tests.data?.has(s.business_id) ?? false,
          country: (code) => countryName(code, 'en'),
          day: (iso, tz) => (iso ? dates.at(iso, tz, 'yyyy-MM-dd') : ''),
          revenue,
          plan: (s) => {
            const plan = plans.data?.get(s.business_id)?.plan;
            return plan ? planName(plan) : '';
          },
          currency: to,
        }),
        t('console.salons.exportCsv'),
      ),
  });
  const q = search.trim().toLowerCase();
  const onSearch = (v: string) => {
    setSearch(v);
    setShown(PAGE);
  };
  const onFilter = (f: SalonFilter) => {
    setFilter(f);
    setShown(PAGE);
  };

  return (
    <>
      <SearchBar value={search} onChangeText={onSearch} placeholder={t('console.salons.search')} testID="console-salon-search" />
      {stats.isError ? (
        <View style={styles.more}>
          <FormError error={stats.error} testID="console-stats-error" />
          <Button label={t('common.retry')} variant="secondary" size="md" onPress={() => void stats.refetch()} testID="console-stats-retry" />
        </View>
      ) : null}
      <QueryState query={salons} isEmpty={(rows) => rows.length === 0} empty={<EmptyState illustration="no-results" message={t('admin.empty')} />}>
        {(rows) => {
          const testSet = tests.data ?? NO_TESTS;
          const found = rows.filter((s) => !q || [s.name, s.code, s.owner_name, s.owner_email].some((v) => v?.toLowerCase().includes(q)));
          const matches = sortSalons(
            found.filter((s) => inFilter(s, filter, testSet)),
            sort,
            revenue,
          );
          return (
            <View style={styles.list}>
              <PillTabs<SalonFilter>
                items={SALON_FILTERS.map((f) => ({
                  key: f,
                  label: t(`console.salons.status.${f}`),
                  count: found.filter((s) => inFilter(s, f, testSet)).length,
                }))}
                value={filter}
                onChange={onFilter}
                testID="console-salon-filter"
              />
              {plans.data && [...plans.data.values()].some((p) => p.plan) ? (
                <Text variant="small" color="textSecondary" testID="console-plan-counts">
                  {PLAN_ORDER.map((k) => t('console.salons.planCount', { plan: planName(k), n: planCounts(rows, plans.data, testSet)[k] })).join(' · ')}
                </Text>
              ) : null}
              <View style={styles.tools}>
                <Text variant="small" color="textSecondary">
                  {t('console.salons.sortBy')}
                </Text>
                {SALON_SORTS.map((k) => (
                  <Chip key={k} label={t(`console.salons.sort.${k}`)} selected={sort === k} onPress={() => setSort(k)} testID={`console-salon-sort-${k}`} />
                ))}
                <Button
                  label={t('console.salons.exportCsv')}
                  icon="download"
                  variant="ghost"
                  size="md"
                  disabled={matches.length === 0}
                  loading={exportCsv.isPending}
                  onPress={() => exportCsv.mutate(matches)}
                  testID="console-salon-export"
                />
              </View>
              <FormError error={exportCsv.error} />
              {matches.length === 0 ? <EmptyState illustration="no-results" message={t('console.salons.noneHere')} /> : null}
              {matches.slice(0, shown).map((s) => {
                const st = stats.data?.get(s.business_id);
                const currency = st && isCurrency(st.currency) ? st.currency : undefined;
                const dup = duplicates.data?.get(s.business_id);
                const plan = plans.data?.get(s.business_id);
                return (
                  <ListRow
                    key={s.business_id}
                    testID={`admin-salon-${s.code}`}
                    title={s.name}
                    meta={[
                      s.owner_deleted_at
                        ? t('console.salons.ownerDeleted', { date: dates.at(s.owner_deleted_at, s.timezone, 'd MMM yyyy') })
                        : [s.owner_name, s.owner_email].filter(Boolean).join(' · '),
                      t('admin.meta', { code: s.code, branches: t('console.salons.branches', { count: s.branches }), date: dates.at(s.created_at, s.timezone, 'd MMM yyyy') }),
                      [countryName(s.country_code, i18n.language), ...(st?.mode ?? '').split(', ').filter(Boolean).map((m) => (isMode(m) ? t(`auth.salonType.${m}`) : m))].filter(Boolean).join(' · '),
                      ...(plan?.plan
                        ? [
                            [
                              t('console.salons.planLine', { plan: planName(plan.plan), length: plan.period_months ? t('console.plans.months', { count: plan.period_months }) : '—' }),
                              ...(plan.next_plan && plan.next_from ? [t('console.salons.planNext', { plan: planName(plan.next_plan), date: dates.day(plan.next_from, 'd MMM yyyy') })] : []),
                            ].join(' · '),
                          ]
                        : []),
                      // C2: what the price is: the list price for its branches and logins, and the currency it is billed in.
                      t('console.salons.listPrice', {
                        price: formatMoney(s.monthly_minor, s.plan_currency),
                        branches: t('console.salons.branches', { count: s.branches }),
                        logins: t('console.salons.logins', { count: s.people }),
                      }),
                      ...(s.local_currency !== s.plan_currency ? [t('console.salons.billedIn', { plan: s.plan_currency, local: s.local_currency })] : []),
                      ...(sort === 'revenue' && s.revenue.length > 0 ? [t('console.salons.paidToDate', { total: showTotal(revenueIn(s, to, fx.data?.rates ?? {})) })] : []),
                      ...(st
                        ? [
                            (['staff', 'customers', 'services'] as const).map((k) => t(`console.salons.${k}`, { count: st[k] })).join(' · '),
                            t('console.salons.sales', {
                              count: st.sales_30d,
                              total: currency ? formatMoney(st.sales_month_minor, currency) : `${st.currency} ${st.sales_month_minor}`,
                            }),
                            st.last_sign_in_at
                              ? t('console.salons.lastActive', { date: dates.at(st.last_sign_in_at, s.timezone, 'd MMM yyyy · HH:mm') })
                              : t('console.salons.never'),
                          ]
                        : []),
                      ...(s.status === 'closed' ? [closedLine(s, t)].filter((l): l is string => l !== null) : []),
                      ...(s.requested_at ? [t('admin.requested', { count: s.requested_months ?? 1, note: s.request_note ?? '' }).trim()] : []),
                      ...(s.pilot_code ? [t('console.access.code', { code: s.pilot_code })] : []),
                      ...(s.admin_note ? [s.admin_note] : []),
                      ...(dup?.name ? [t('console.salons.sameName', { salons: otherSalons(dup.name, s.name) })] : []),
                      ...(dup?.phone ? [t('console.salons.samePhone', { salons: otherSalons(dup.phone, s.name) })] : []),
                    ]}
                    badges={
                      <View style={styles.badges}>
                        <StatusPill
                          status={TONE[s.status] ?? 'expired'}
                          label={accessLabel(s, t, (d) => dates.day(d, 'd MMM yyyy'), { billingOff, at: (iso) => dates.at(iso, s.timezone, 'd MMM yyyy') })}
                        />
                        {s.requested_at ? <StatusPill status="pending_approval" label={t('admin.asked')} /> : null}
                        {st?.closed && s.status !== 'closed' ? <StatusPill status="cancelled" label={t('console.salons.closed')} /> : null}
                        {otherCardCountry(plan) ? <StatusPill tone="warning" label={t('console.salons.cardCountry', { country: countryName(plan!.card_country!, i18n.language) })} /> : null}
                        {dup ? <StatusPill status="pending_approval" label={t('console.salons.duplicate')} /> : null}
                        {tests.data?.has(s.business_id) ? <StatusPill tone="info" label={t('console.salons.test')} /> : null}
                      </View>
                    }
                    chevron
                    onPress={() => setOpen(s)}
                  />
                );
              })}
              {matches.length > shown ? (
                <View style={styles.more}>
                  <Text variant="small" color="textSecondary" tabular testID="console-salons-showing">
                    {t('console.salons.showing', { shown, total: matches.length })}
                  </Text>
                  <Button label={t('console.salons.showMore')} variant="secondary" size="md" onPress={() => setShown((n) => n + PAGE)} testID="console-salons-more" />
                </View>
              ) : null}
            </View>
          );
        }}
      </QueryState>
      <BottomSheet open={current !== null} onClose={close} title={current?.name ?? ''}>
        {current ? (
          <SalonSheet
            salon={current}
            closed={stats.data?.get(current.business_id)?.closed ?? false}
            onDone={close}
            onHistory={() => {
              const s = current;
              close();
              onHistory({ id: s.business_id, name: s.name });
            }}
          />
        ) : null}
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  badges: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  more: { gap: spacing.sm, alignItems: 'center' },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
});
