import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { lazy, Suspense, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { LockCard } from '@/features/plan/PlanLock';
import { useLocked } from '@/features/plan/locks';
import { can } from '@/lib/permissions';
import { branchMonth } from '@/lib/branchDay';
import type { MonthKey } from '@/lib/dates';
import { fileSlug, printHtml, shareCsv, sharePdf } from '@/lib/exportFile';
import { isLanguage, isRtlLanguage, taxDisplayName } from '@/lib/i18n';
import { useDates } from '@/lib/useDates';
import { semantic, spacing, useTheme } from '@/theme';
import { Button, FormError, HeaderBand, KpiCard, ListRow, MonthSwitcher, PillTabs, QueryState, Screen } from '@/ui';

import { reportTypesFor, useOwnerControl, useReport, type ReportType } from './api';
import { ControlLine, useControlWords } from './ControlLine';
import { buildReport, csvHeader, type ReportView } from './definitions';
import { reportCsv, reportHtml } from './export';
import { ReportTable } from './ReportTable';

/** The chart library loads with the first report, not with the website (brief 4.4). */
const ReportChart = lazy(() => import('./ReportChart').then((m) => ({ default: m.ReportChart })));

/**
 * Reports: pick a report and a month; summary, chart, table; print, PDF and CSV. Each login type has its own list
 * (reportTypesFor); owner and manager also reach the Approvals list from here.
 */
export function ReportsScreen({ asTab = false }: { asTab?: boolean }) {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const dates = useDates();
  const { business, branch, role } = useWorkspace();
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const types = useMemo(() => reportTypesFor(role, { vat_mode: branch.vat_mode }), [role, branch.vat_mode]);
  const [picked, setType] = useState<ReportType>(types.includes(params.type as ReportType) ? (params.type as ReportType) : types[0]!);
  // VAT switched off while its report was open: back to the first report.
  const type = types.includes(picked) ? picked : types[0]!;
<<<<<<< special-hours
  const [month, setMonth] = useState<MonthKey>(branchMonth(business.timezone));
=======
  const [month, setMonth] = useState<MonthKey>(businessMonth(new Date(), business.timezone));
  // Customers, stock and leave are Full Reports: part of Advanced.
  const lockedReport = useLocked()('full_reports') && (type === 'customers' || type === 'stock' || type === 'leave');
>>>>>>> pricing-plans
  const report = useReport(type, business.id, branch.id, month);
  // The control summary: owner, accountant, and managers for their branch (E8).
  const seesControl = role === 'owner' || role === 'accountant' || role === 'manager';
  const control = useOwnerControl(branch.id, seesControl);
  const controlWords = useControlWords();
  const view = useMemo<ReportView | null>(
    () => (report.data && report.data.type === type ? buildReport(report.data, { t, day: dates.day, tax2Name: branch.tax2_name && taxDisplayName(branch.tax2_name) }) : null),
    [report.data, type, t, dates.day, branch.tax2_name],
  );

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
      rtl: isLanguage(i18n.language) && isRtlLanguage(i18n.language),
      ink: theme.colors.text,
      muted: theme.colors.textSecondary,
      line: theme.colors.divider,
      error: semantic.error.main,
      warning: semantic.warning.main,
    });
  const pdf = useMutation({ mutationFn: () => sharePdf(html(), title) });
  const print = useMutation({ mutationFn: () => printHtml(html()) });
  const csv = useMutation({ mutationFn: () => shareCsv(docName, reportCsv(view!, csvHeader(type, t)), title) });
  const web = Platform.OS === 'web';

  return (
    <Screen
      refreshing={report.isRefetching}
      onRefresh={() => {
        void report.refetch();
        void control.refetch();
      }}
      header={
        <HeaderBand title={t('reports.title')} subtitle={t('reports.subtitle')} onBack={asTab ? undefined : true}>
          {types.length > 1 ? (
            <PillTabs<ReportType>
              items={types.map((key) => ({ key, label: t(`reports.types.${key}`) }))}
              value={type}
              onChange={setType}
              testID="report-type"
            />
          ) : null}
          <MonthSwitcher value={month} onChange={setMonth} />
        </HeaderBand>
      }
      footer={
        // A list of customers leaves the app only with the owner (B2: only the owner exports customers).
        lockedReport || (type === 'customers' && !can(role, 'exportCustomers')) ? undefined : (
        <View style={styles.footer}>
          {!web ? (
            <View style={styles.flex}>
              <Button label={t('reports.print')} icon="printer" variant="outline" disabled={!view} loading={print.isPending} onPress={() => print.mutate()} testID="report-print" />
            </View>
          ) : null}
          <View style={styles.flex}>
            <Button
              label={t(web ? 'reports.printPdf' : 'reports.pdf')}
              icon="fileText"
              variant="outline"
              disabled={!view}
              loading={pdf.isPending}
              onPress={() => pdf.mutate()}
              testID="report-pdf"
            />
          </View>
          <View style={styles.flex}>
            <Button label={t('reports.csv')} icon="download" disabled={!view} loading={csv.isPending} onPress={() => csv.mutate()} testID="report-csv" />
          </View>
        </View>
        )
      }
    >
      <View style={styles.body}>
        <FormError error={pdf.error ?? print.error ?? csv.error} />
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
        {lockedReport ? <LockCard feature="full_reports" /> : <QueryState query={report}>
          {() =>
            view ? (
              <View style={styles.body}>
                <View style={styles.kpis}>
                  {view.kpis.map((k) => (
                    <KpiCard key={k.key} label={k.label} value={k.value} sub={k.sub} delta={k.delta} style={styles.kpi} testID={`report-kpi-${k.key}`} />
                  ))}
                </View>
                <Suspense fallback={null}>
                  <ReportChart chart={view.chart} />
                </Suspense>
                <ReportTable view={view} />
              </View>
            ) : null
          }
        </QueryState>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.lg },
  kpis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  kpi: { flexGrow: 1, flexBasis: '45%' },
  footer: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },
});
