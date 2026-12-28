/** The Pet Report (Release 6B): a pet branch's month, as report_pets counts it. One visit is one pet on one day. */
import type { PetReport } from './api';
import type { ReportView } from './definitions';

export function petReport(r: PetReport, R: (key: string, values?: Record<string, unknown>) => string, t: (key: string) => string): ReportView {
  const kind = (k: string) => t(`pets.kind.${k}`);
  const size = (s: string | null) => (s === null ? R('pets.noSize') : t(`pets.size.${s}`));
  const line = (id: string, group: string, name: string, visits: number) => ({ id, cells: [group, name, String(visits)], csv: [group, name, visits] });
  return {
    kpis: [
      { key: 'visits', label: R('pets.visits'), value: String(r.visits) },
      { key: 'pets', label: R('pets.pets'), value: String(r.pets) },
      { key: 'cameBack', label: R('pets.cameBack'), value: String(r.came_back), sub: R('pets.cameBackHint') },
      { key: 'afterReminder', label: R('pets.afterReminder'), value: String(r.after_reminder), sub: R('pets.afterReminderHint') },
      { key: 'vaccinations', label: R('pets.vaccinations'), value: String(r.vaccinations_ending) },
      { key: 'due', label: R('pets.due'), value: String(r.pets_due), sub: R('kpi.asOfNow') },
    ],
    chart: { title: R('pets.byKind'), names: true, money: false, bars: r.by_kind.map((k) => ({ label: kind(k.kind), value: k.visits })) },
    columns: [{ label: R('pets.by') }, { label: R('pets.group') }, { label: R('pets.visits'), numeric: true }],
    rows: [
      ...r.by_kind.map((k) => line(`kind-${k.kind}`, R('pets.kind'), kind(k.kind), k.visits)),
      ...r.by_size.map((s) => line(`size-${s.size ?? 'none'}`, R('pets.size'), size(s.size), s.visits)),
    ],
    empty: R('pets.empty'),
  };
}
