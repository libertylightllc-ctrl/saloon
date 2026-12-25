import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { PrepaidReport } from '@/features/prepaid/report/PrepaidReport';
import { branchMonth } from '@/lib/branchDay';
import type { MonthKey } from '@/lib/dates';
import { PillTabs } from '@/ui';

import { reportTypesFor, type ReportType } from './api';
import { MonthReport } from './MonthReport';

/**
 * Reports: pick a report, and for most a month. Each login type has its own list (reportTypesFor). Prepaid & Loyalty is
 * as of today, so it has no month.
 */
export function ReportsScreen({ asTab = false }: { asTab?: boolean }) {
  const { t } = useTranslation();
  const { business, branch, role } = useWorkspace();
  const params = useLocalSearchParams<{ type?: string }>();
  const home = ((branch.settings ?? {}) as Record<string, unknown>).home_service !== undefined;
  const types = useMemo(
    () => reportTypesFor(role, { vat_mode: branch.vat_mode, home, pets: branch.mode === 'pets' }),
    [role, branch.vat_mode, home, branch.mode],
  );
  const [picked, setType] = useState<ReportType>(
    types.includes(params.type as ReportType) ? (params.type as ReportType) : types[0]!,
  );
  // VAT switched off while its report was open: back to the first report.
  const type = types.includes(picked) ? picked : types[0]!;
  const [month, setMonth] = useState<MonthKey>(branchMonth(business.timezone));
  const tabs =
    types.length > 1 ? (
      <PillTabs<ReportType>
        items={types.map((key) => ({ key, label: t(`reports.types.${key}`) }))}
        value={type}
        onChange={setType}
        testID="report-type"
      />
    ) : null;
  return type === 'prepaid' ? (
    <PrepaidReport tabs={tabs} asTab={asTab} />
  ) : (
    <MonthReport type={type} month={month} onMonth={setMonth} tabs={tabs} asTab={asTab} />
  );
}
