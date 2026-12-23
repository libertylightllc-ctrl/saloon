/**
 * Reports → Prepaid & Loyalty (owner, 23 Dec 2026): who holds packages, memberships, gift cards and points, as of today,
 * for the whole salon. A row opens the customer. Owner and accountant also see what is owed, checked against the books.
 * On a plan without packages the lists stay open while customers still hold something.
 */
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { LockCard } from '@/features/plan/PlanLock';
import { useLocked } from '@/features/plan/locks';
import { reportCsv, reportHtml } from '@/features/reports/export';
import { ReportFooter } from '@/features/reports/ReportFooter';
import { ReportTable } from '@/features/reports/ReportTable';
import { useReportInk } from '@/features/reports/useReportInk';
import { businessDate } from '@/lib/dates';
import { fileSlug } from '@/lib/exportFile';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Card, HeaderBand, KpiCard, PillTabs, QueryState, Screen, Text } from '@/ui';

import { usePrepaidReport } from './api';
import { buildPrepaidView, nothingHeld, sectionsOf, type PrepaidSection } from './view';

export function PrepaidReport({ tabs, asTab }: { tabs: ReactNode; asTab: boolean }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { business, branch, role, rules } = useWorkspace();
  const params = useLocalSearchParams<{ section?: string }>();
  const report = usePrepaidReport(business.id);
  const locked = useLocked()('packages');
  const [picked, setPicked] = useState<PrepaidSection>(
    (params.section as PrepaidSection) ?? 'packages',
  );
  const ink = useReportInk();
  const d = report.data;
  const sections = d ? sectionsOf(d) : [];
  const section = sections.includes(picked) ? picked : 'packages';
  const view = d
    ? buildPrepaidView(d, section, {
        t,
        day: dates.day,
        at: (iso) => businessDate(new Date(iso), business.timezone),
        phones: can(role, 'exportCustomers'),
      })
    : null;
  const closed = locked && d !== undefined && nothingHeld(d);
  const title = `${t('reports.types.prepaid')}: ${t(`prepaid.report.sections.${section}`)}`;
  const asOf = d ? t('prepaid.report.asOf', { date: dates.day(d.today, 'd MMM yyyy') }) : '';
  const opensCustomers = can(role, 'viewCustomers', rules);
  return (
    <Screen
      refreshing={report.isRefetching}
      onRefresh={() => void report.refetch()}
      header={
        <HeaderBand
          title={t('reports.types.prepaid')}
          subtitle={asOf || t('reports.title')}
          onBack={asTab ? undefined : true}
        >
          {tabs}
        </HeaderBand>
      }
      footer={
        closed ? undefined : (
          <ReportFooter
            ready={view !== null}
            title={title}
            docName={`${fileSlug(business.name)}-${section.replace('_', '-')}-${d?.today ?? ''}`}
            html={() =>
              reportHtml(view!, {
                businessName: business.name,
                branchName: branch.name,
                title,
                period: asOf,
                control: view!.books ? [view!.books.text] : [],
                generated: t('reports.generated', {
                  at: dates.at(new Date(), business.timezone, 'd MMM yyyy HH:mm'),
                }),
                ...ink,
              })
            }
            csv={() => reportCsv(view!, view!.csvHeader)}
          />
        )
      }
    >
      {closed ? (
        <LockCard feature="packages" />
      ) : (
        <QueryState query={report}>
          {() =>
            view ? (
              <View style={styles.body} testID="prepaid-report">
                <PillTabs<PrepaidSection>
                  items={sections.map((key) => ({
                    key,
                    label: t(`prepaid.report.sections.${key}`),
                  }))}
                  value={section}
                  onChange={setPicked}
                  testID="prepaid-section"
                />
                <View style={styles.kpis}>
                  {view.kpis.map((k) => (
                    <KpiCard
                      key={k.key}
                      label={k.label}
                      value={k.value}
                      sub={k.sub}
                      style={styles.kpi}
                      testID={`report-kpi-${k.key}`}
                    />
                  ))}
                </View>
                {view.books ? (
                  <Card variant="outlined" testID="prepaid-books">
                    <Text
                      variant="small"
                      color={view.books.same ? 'textSecondary' : undefined}
                      weight={view.books.same ? undefined : 'semibold'}
                    >
                      {view.books.text}
                    </Text>
                  </Card>
                ) : null}
                <ReportTable
                  view={view}
                  onRow={
                    opensCustomers
                      ? (id) => router.push({ pathname: '/customers/[id]', params: { id } })
                      : undefined
                  }
                />
              </View>
            ) : null
          }
        </QueryState>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kpi: { flexGrow: 1, flexBasis: '45%' },
});
