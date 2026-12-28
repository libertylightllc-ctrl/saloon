import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { isCurrency } from '@/lib/currencies';
import { formatMoney } from '@/lib/money';
import { useDates } from '@/lib/useDates';
import { spacing } from '@/theme';
import { Button, Chip, EmptyState, ListRow, QueryState, ScrollRow, StatusPill } from '@/ui';

import { useActivityText } from '@/features/activity/activityText';
import { useAdminInvoices } from '@/features/plan/invoiceApi';
import { useInvoicePdf } from '@/features/plan/InvoiceList';

import { ACTIVITY_KINDS, useActivity, usePlanEvents, useTestSalons, type ActivityKind } from './api';
import { useConsoleTime } from './zone';
import { personName } from './people';
import { accessNote, mergeRepeatRequests } from './planEvents';

const KIND_STATUS = { request: 'pending_approval', activate: 'valid', end: 'cancelled', decline: 'cancelled', offer: 'valid' } as const;
/** The event's date in words: the column is paid_until for every kind, but a free period, pilot or access change
 *  stores the end of free time there. */
const UNTIL = {
  pilot: 'console.access.pilotUntil',
  trial: 'console.access.freeUntil',
  access: 'console.access.freeUntil',
  offer: 'console.access.freeUntil',
} as const;

/** Every plan request, payment and ending, newest first; a request sent again is one row (final brief E3). */
export function PlansTab() {
  const { t } = useTranslation();
  const dates = useDates();
  const events = usePlanEvents();
  const time = useConsoleTime();
  const tests = useTestSalons();
  // Each payment's invoice (console Part 2.2), by its payment.
  const invoices = new Map((useAdminInvoices().data ?? []).map((i) => [i.event_id, i]));
  const pdf = useInvoicePdf();
  return (
    <QueryState query={events} isEmpty={(rows) => rows.length === 0} empty={<EmptyState illustration="no-results" message={t('console.plans.empty')} />}>
      {(rows) => (
        <View style={styles.list}>
          {mergeRepeatRequests(rows).map((e) => (
            <ListRow
              key={e.id}
              title={e.salon}
              testID={`plan-event-${e.kind}-${e.salon}`}
              meta={[
                [
                  e.months ? t('console.plans.months', { count: e.months }) : null,
                  e.amount_minor !== null && e.currency ? (isCurrency(e.currency) ? formatMoney(e.amount_minor, e.currency) : `${e.currency} ${e.amount_minor}`) : null,
                  e.paid_until && !(e.kind === 'access' && e.note?.startsWith('comp:')) ? t(UNTIL[e.kind as keyof typeof UNTIL] ?? 'admin.until', { date: dates.day(e.paid_until, 'd MMM yyyy') }) : null,
                  invoices.get(e.id)?.number ?? null,
                  // Paid on top of time still running (owner's brief A5): "13 months paid in 3 payments".
                  e.kind === 'activate' && (e.stack_payments ?? 1) > 1
                    ? t('console.plans.stack', { months: t('console.plans.months', { count: e.stack_months ?? 0 }), count: e.stack_payments })
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—',
                [time.at(e.created_at), personName(e.by_name, t), e.kind === 'access' ? accessNote(e.note, t) : e.note].filter(Boolean).join(' · '),
                ...(e.repeats > 1 ? [t('console.plans.repeats', { count: e.repeats, date: time.at(e.first_at) })] : []),
              ]}
              trailing={
                invoices.has(e.id) ? (
                  <Button
                    label={t('plan.invoices.download')}
                    icon="download"
                    variant="ghost"
                    size="sm"
                    loading={pdf.isPending && pdf.variables?.event_id === e.id}
                    onPress={() => pdf.mutate(invoices.get(e.id)!)}
                    testID={`plan-event-invoice-${e.salon}`}
                  />
                ) : undefined
              }
              badges={
                <View style={styles.badges}>
                  <StatusPill
                    status={KIND_STATUS[e.kind as keyof typeof KIND_STATUS] ?? 'pending_approval'}
                    label={t(`console.plans.kinds.${e.kind}` as 'console.plans.kinds.request', { defaultValue: e.kind })}
                  />
                  {tests.data?.has(e.business_id) ? <StatusPill tone="info" label={t('console.salons.test')} /> : null}
                  {e.mark === 'test' || e.mark === 'void' ? <StatusPill status="cancelled" label={t(`console.payments.mark.${e.mark}`)} /> : null}
                </View>
              }
            />
          ))}
        </View>
      )}
    </QueryState>
  );
}

/** The platform's events across salons (or of one salon), newest first (still-open brief, Part 3.1): sign-ups,
 *  sign-ins, salons opened, closed and reopened, plan changes, payments, support and errors. A salon's own history
 *  stays in the salon. */
export function ActivityTab({ salon, onClear }: { salon: { id: string; name: string } | null; onClear: () => void }) {
  const { t } = useTranslation();
  const [kind, setKind] = useState<ActivityKind | null>(null);
  const activity = useActivity(salon?.id ?? null, kind);
  const time = useConsoleTime();
  const activityText = useActivityText();
  return (
    <>
      <ScrollRow wraps contentContainerStyle={styles.filter} chosen={(salon ? 1 : 0) + (kind ? ACTIVITY_KINDS.indexOf(kind) + 1 : 0)}>
        {salon ? <Chip label={`${salon.name}  ×`} selected onPress={onClear} testID="console-activity-clear" /> : null}
        <Chip label={t('console.activity.kinds.all')} selected={kind === null} onPress={() => setKind(null)} testID="console-activity-kind-all" />
        {ACTIVITY_KINDS.map((k) => (
          <Chip
            key={k}
            label={t(`console.activity.kinds.${k}`)}
            selected={kind === k}
            onPress={() => setKind(k)}
            testID={`console-activity-kind-${k}`}
          />
        ))}
      </ScrollRow>
      <QueryState query={activity} isEmpty={(rows) => rows.length === 0} empty={<EmptyState illustration="no-results" message={t('console.activity.empty')} />}>
        {(rows) => (
          <View style={styles.list}>
            {rows.map((a) => (
              <ListRow
                key={a.id}
                // The app's own words (owner's brief A8), in Dubai time.
                title={activityText(a.summary)}
                // What failed and who called is at the end of an error's line: never cut off.
                titleLines={a.kind === 'error' ? 12 : 2}
                testID={`console-activity-${a.kind}`}
                meta={[
                  [t(`console.activity.kinds.${a.kind as ActivityKind}`, { defaultValue: a.kind }), a.salon, personName(a.actor, t), time.at(a.created_at)]
                    .filter(Boolean)
                    .join(' · '),
                ]}
              />
            ))}
          </View>
        )}
      </QueryState>
    </>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.sm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  filter: { flexDirection: 'row', gap: spacing.xs, paddingBottom: spacing.xs },
});
