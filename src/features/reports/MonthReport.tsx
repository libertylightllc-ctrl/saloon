import { useRouter } from 'expo-router';
import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { LockCard } from '@/features/plan/PlanLock';
import { useLocked } from '@/features/plan/locks';
import { branchToday } from '@/lib/branchDay';
import { shiftMonth, type MonthKey } from '@/lib/dates';
import { fileSlug } from '@/lib/exportFile';
import { taxDisplayName } from '@/lib/i18n';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { HeaderBand, KpiCard, ListRow, MonthSwitcher, QueryState, Screen } from '@/ui';

import { monthBounds, useOwnerControl, useReport, type MonthReportType } from './api';
import { ControlLine, useControlWords } from './ControlLine';
import { buildReport, csvHeader, type ReportView } from './definitions';
import { reportCsv, reportHtml } from './export';
import { MonthHero } from './MonthHero';
import { ReportFooter } from './ReportFooter';
import { ReportTable } from './ReportTable';
import { useReportInk } from './useReportInk';
import { againstLastMonth } from './weeks';

/** The chart library loads with the first report, not with the website (brief 4.4). */
const ReportChart = lazy(() => import('./ReportChart').then((m) => ({ default: m.ReportChart })));

/**
 * A report of one month: summary, chart, table; print, PDF and CSV. Owner and manager also reach the Approvals list from
 * here.
 */
export function MonthReport({
  type,
  month,
  onMonth,
  tabs,
  asTab,
}: {
  type: MonthReportType;
  month: MonthKey;
  onMonth: (month: MonthKey) => void;
  /** The report chooser. */
  tabs: ReactNode;
  asTab: boolean;
}) {
  const { t } = useTranslation();
  const ink = useReportInk();
  const dates = useDates();
  const { business, branch, role } = useWorkspace();
  const router = useRouter();
  // Customers, stock and leave are Full Reports, and the Pet Report is its own feature: part of Advanced.
  const feature = type === 'pets' ? 'pet_report' : type === 'customers' || type === 'stock' || type === 'leave' ? 'full_reports' : null;
  const locked = useLocked();
  const lockedReport = feature !== null && locked(feature);
  const report = useReport(type, business.id, branch.id, month, !(type === 'pets' && lockedReport));
  // The same report of the month before, for "compared with" on the sales; without it the card says nothing about it.
  const lastMonth = shiftMonth(month, -1);
  const before = useReport('monthly', business.id, branch.id, lastMonth, type === 'monthly').data;
  // The control summary: owner, accountant, and managers for their branch (E8).
  const seesControl = role === 'owner' || role === 'accountant' || role === 'manager';
  const control = useOwnerControl(branch.id, seesControl);
  const controlWords = useControlWords();
  const today = branchToday(business.timezone);
  const view = useMemo<ReportView | null>(
    () => (report.data && report.data.type === type ? buildReport(report.data, { t, day: dates.day, tax2Name: branch.tax2_name && taxDisplayName(branch.tax2_name), today }) : null),
    [report.data, type, t, dates.day, branch.tax2_name, today],
  );

  const against =
    report.data?.type === 'monthly' && before?.type === 'monthly'
      ? againstLastMonth(report.data.data.days, before.data.days, month === today.slice(0, 7) ? today : null)
      : null;
  const lastDay = monthBounds(lastMonth).to;
  const compared = against && {
    diff: against.diff,
    period:
      against.upTo === null
        ? dates.day(lastDay, 'MMMM')
        : against.upTo === 1
          ? dates.day(`${lastMonth}-01`, 'd MMM')
          : `1–${dates.day(`${lastMonth}-${String(Math.min(against.upTo, Number(lastDay.slice(8)))).padStart(2, '0')}`, 'd MMM')}`,
  };
  const title = t(`reports.types.${type}`);
  const period = dates.day(`${month}-01`, 'MMMM yyyy');
  const docName = `${fileSlug(business.name)}-${type}-${month}`;
  const html = () =>
    reportHtml(view!, {
      businessName: business.name,
      branchName: branch.name,
      title,
      period,
      control: seesControl && control.data ? controlWords(control.data) : [],
      generated: t('reports.generated', { at: dates.at(new Date(), business.timezone, 'd MMM yyyy HH:mm') }),
      ...ink,
    });
  return (
    <Screen
      refreshing={report.isRefetching}
      onRefresh={() => {
        void report.refetch();
        void control.refetch();
      }}
      header={
        <HeaderBand title={t('reports.title')} subtitle={t('reports.subtitle')} onBack={asTab ? undefined : true}>
          {tabs}
          <MonthSwitcher value={month} onChange={onMonth} />
        </HeaderBand>
      }
      footer={
        // A list of customers leaves the app only with the owner (B2: only the owner exports customers).
        lockedReport || (type === 'customers' && !can(role, 'exportCustomers')) ? undefined : (
          <ReportFooter
            ready={view !== null}
            title={title}
            docName={docName}
            html={html}
            csv={() => reportCsv(view!, csvHeader(type, t))}
          />
        )
      }
    >
      <View style={styles.body}>
        {/* The report's own numbers come first (owner, 30 Dec 2026): on the monthly report the month's sales beside last month's. */}
        {lockedReport ? (
          <LockCard feature={feature} />
        ) : (
          <QueryState query={report}>
            {() =>
              !view ? null : report.data?.type === 'monthly' ? (
                <MonthHero days={report.data.data.days} compared={compared} />
              ) : (
                <ReportKpis view={view} />
              )
            }
          </QueryState>
        )}
        {seesControl ? <ControlLine query={control} /> : null}
        {can(role, 'viewApprovals') ? (
          <ListRow
            title={t('approvalLog.title')}
            meta={[t('approvalLog.subtitle')]}
            chevron
            onPress={() => router.push('/approvals')}
            testID="reports-approvals"
          />
        ) : null}
        {view && !lockedReport ? (
          <>
            {type === 'monthly' ? <ReportKpis view={view} without="sales" /> : null}
            <Suspense fallback={null}>
              <ReportChart chart={view.chart} />
            </Suspense>
            <ReportTable view={view} />
          </>
        ) : null}
      </View>
    </Screen>
  );
}

function ReportKpis({ view, without }: { view: ReportView; without?: string }) {
  return (
    <View style={styles.kpis}>
      {view.kpis.filter((k) => k.key !== without).map((k) => (
        <KpiCard key={k.key} label={k.label} value={k.value} sub={k.sub} delta={k.delta} style={styles.kpi} testID={`report-kpi-${k.key}`} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kpi: { flexGrow: 1, flexBasis: '45%' },
});
