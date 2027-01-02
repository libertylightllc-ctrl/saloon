/**
 * Changes lines for privacy (still-open brief of 29 Nov 2026, Part 3): data exported or deleted on request, a closed
 * salon's data to be deleted, kept or deleted, how long closed salons are kept, and new terms. Which record, never who.
 */
import type { AuditRow } from './api';

type Translate = (key: string, values?: Record<string, unknown>) => string;

const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const text = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));

/** The sentence; null when the line is not in the expected form (shown raw); undefined when it is not one of these. */
export function privacySentence(r: AuditRow, t: Translate, long: (d: string) => string): string | null | undefined {
  const salon = r.salon ?? r.subject ?? '—';
  const b = r.before ?? {};
  const a = r.after ?? {};
  const reason = text(a.reason) ?? '—';
  switch (r.action) {
    case 'data:export':
      // "Palm Salon: all data exported · The owner asked by email" (Part 3.2).
      return t('console.audit.data.export', { salon, reason });
    case 'data:person_export':
    case 'data:person_erase': {
      // "Palm Salon: personal data of one customer deleted (customer 1a2b3c4d) · Asked in writing" (Part 3.2).
      const kind = a.kind === 'staff' || a.kind === 'customer' ? t(`console.audit.data.kind.${a.kind}`) : '—';
      const values = { salon, kind, record: r.subject ?? '—', reason };
      return t(r.action === 'data:person_export' ? 'console.audit.data.personExport' : 'console.audit.data.personErase', values);
    }
    case 'salon:delete_data': {
      // "Palm Salon: all data to be deleted on 30 Dec 2026 · The owner asked by email" (Part 3.2), or, by the daily job,
      // "… (closed longer than 12 months)" (Part 3.3).
      const date = isDate(a.delete_on) ? long(a.delete_on) : '—';
      if (a.source === 'retention') return t('console.audit.data.deleteRetention', { salon, date, months: typeof a.months === 'number' ? a.months : '—' });
      return t('console.audit.data.deleteData', { salon, date, reason });
    }
    case 'salon:keep_data':
      // Called off from the console with a reason, or by reopening the salon.
      if (a.because === 'reopened') return t('console.audit.data.keptReopened', { salon });
      return t('console.audit.data.keepData', { salon, reason });
    case 'salon:data_deleted':
      // "palm: all data deleted on 30 Dec 2026": only the code stays (Part 3.2).
      return t(a.source === 'retention' ? 'console.audit.data.deletedRetention' : 'console.audit.data.deleted', {
        salon,
        date: isDate(a.deleted_on) ? long(a.deleted_on) : '—',
      });
    case 'settings:retention': {
      // "Closed salons' data kept for 24 months (was 12) · Our lawyer said two years · 2 salons waiting are no longer
      // due" (Part 3.3).
      if (typeof a.retention_months !== 'number' || typeof b.retention_months !== 'number') return null;
      const line = t('console.audit.retention', { to: a.retention_months, from: b.retention_months, reason });
      return typeof a.waiting_again === 'number' && a.waiting_again > 0 ? `${line} · ${t('console.audit.retentionAgain', { count: a.waiting_again })}` : line;
    }
    case 'settings:terms':
      // "Privacy Policy: last updated 29 Dec 2026 → 15 Jan 2027, nobody asked · A clearer sentence" (owner, 30 Dec 2026).
      if (a.page === 'terms' || a.page === 'privacy') {
        if (!isDate(a.updated) || !isDate(b.updated)) return null;
        return t(a.important === true ? 'console.audit.pageImportant' : 'console.audit.pageSmall', {
          page: t(`legal.${a.page}.title`),
          from: long(b.updated),
          to: long(a.updated),
          reason,
        });
      }
      // "Terms: 29 Nov 2026 → 1 Dec 2026, every owner asked to accept again · New refunds section" (Part 3.4).
      if (!isDate(a.terms_version) || !isDate(b.terms_version)) return null;
      return t('console.audit.terms', { from: long(b.terms_version), to: long(a.terms_version), reason });
    // "Nightly copy paused for 3 hours", "… last day of the store's key: 2 Jan 2028" (owner, 2 Jan 2027).
    case 'night_copy:pause':
      return t('console.audit.night.pause', { n: typeof a.hours === 'number' ? a.hours : '—' });
    case 'night_copy:resume':
      return t('console.audit.night.resume');
    case 'night_copy:now':
      return t('console.audit.night.now');
    case 'night_copy:key':
      return isDate(a.ends_on) ? t('console.audit.night.key', { date: long(a.ends_on) }) : null;
    default:
      return undefined;
  }
}
