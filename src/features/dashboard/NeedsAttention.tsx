import { useRouter, type Href } from 'expo-router';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { DOC_STATUS } from '@/features/compliance/labels';
import { useDeliveries } from '@/features/deliveries/api';
import { useLocked } from '@/features/plan/locks';
import { useNotClosed } from '@/features/queue/useNotClosed';
import { formatMoney } from '@/lib/money';
import { can } from '@/lib/permissions';
import { useDates } from '@/lib/useDates';
import { semantic, spacing } from '@/theme';
import { Button, STATUS_TONE, Text, type StatusKey } from '@/ui';

import type { Dashboard } from './api';
import { dayPattern, olderUnclosed } from './earlierDays';
import { ListCard } from './parts';

/** The rest open with "Show All". */
const SHOWN = 3;

interface Item {
  key: string;
  title: string;
  sub: string;
  status: StatusKey;
  /** The pill's words when the status name alone would mislead (a compliance record expiring in 2 days). */
  label?: string;
  action: string;
  href: Href;
}

/** Home "Needs attention": closes waiting for the owner, days never closed, low stock, tools due a
 * service, deliveries waiting for prices and supplier bills overdue or due this week. */
export function NeedsAttention({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const router = useRouter();
  const dates = useDates();
  const { branch, role } = useWorkspace();
  const waiting = useDeliveries(branch.id, can(role, 'priceDelivery'));
  // What the plan does not include is not asked for (bills to pay and shifts to finish still are).
  const locked = useLocked();
  const notClosed = useNotClosed().length;
  const closing = data.closing;
  const [all, setAll] = useState(false);
  const items: Item[] = [];

  if (closing && can(role, 'approveClosing')) {
    for (const p of closing.pending) {
      // A big difference waits for the owner alone (25 Dec 2026).
      if (p.needs_owner && role !== 'owner') continue;
      items.push({
        key: `close-${p.business_date}`,
        title: t('home.attention.closePending', { date: dates.day(p.business_date, 'EEE d MMM') }),
        sub: t('home.attention.closePendingSub', { amount: formatMoney(p.variance_minor ?? 0) }),
        status: 'pending_approval',
        action: t('home.attentionActions.review'),
        href: { pathname: '/cash-closing/[date]', params: { date: p.business_date } },
      });
    }
  }
  if (closing && can(role, 'countCash')) {
    // Days older than the last week, as one alert: the oldest, "and N more" (A-to-Z answers, 14 Dec 2026).
    const older = olderUnclosed(closing);
    if (older) {
      // Each language's own pattern for a day here (Arabic: "يوم السبت 4 أكتوبر"), as in the last week's lines.
      const date = dates.day(older.oldest, dayPattern(older.oldest, data.business_date, t('home.attention.dayPattern')));
      items.push({
        key: 'unclosed-older',
        title: older.more > 0 ? t('home.attention.unclosedMore', { date, count: older.more }) : t('home.attention.unclosed', { date }),
        sub: t('home.attention.unclosedSub'),
        status: 'overdue',
        action: t('home.attentionClose'),
        href: { pathname: '/cash-closing/[date]', params: { date: older.oldest } },
      });
    }
    for (const day of closing.unclosed_days) {
      items.push({
        key: `unclosed-${day}`,
        // Arabic: "لم يُغلق يوم السبت 12 ديسمبر", like the older days' line (the owner, 14 Dec 2026).
        title: t('home.attention.unclosed', { date: dates.day(day, t('home.attention.dayPattern')) }),
        sub: t('home.attention.unclosedSub'),
        status: 'overdue',
        action: t('home.attentionClose'),
        href: { pathname: '/cash-closing/[date]', params: { date: day } },
      });
    }
  }
  if (notClosed > 0) {
    items.push({
      key: 'visits-not-closed',
      title: t('home.attention.visitsNotClosed', { count: notClosed }),
      sub: t('home.attention.visitsNotClosedSub'),
      status: 'overdue',
      label: t('notClosed.heading'),
      action: t('home.attentionActions.review'),
      href: { pathname: '/queue', params: { view: 'list' } },
    });
  }
  const stock = data.stock;
  // Out of stock leads, then low (owner's app check A6), counted as Inventory counts them; below zero needs a stock
  // count: "11 items out of stock · 1 needs a stock count" (owner's fix list, 16 Nov).
  const out = stock?.out ?? 0;
  const needed = stock?.count_needed ?? 0;
  if (stock && (stock.low > 0 || out > 0) && role !== 'accountant' && !locked('stock')) {
    const names = [...(stock.out_items ?? []), ...stock.low_items].slice(0, 3).join(', ');
    items.push({
      key: 'low-stock',
      title:
        out > 0
          ? [t('home.attention.outOfStock', { count: out }), ...(needed > 0 ? [t('home.attention.countNeeded', { count: needed })] : [])].join(' · ')
          : t('home.attention.lowStock', { count: stock.low }),
      sub: out > 0 && stock.low > 0 ? `${t('inventory.lowShort', { n: stock.low })} · ${names}` : names,
      status: out > 0 ? 'out_of_stock' : 'low',
      action: t('home.attentionActions.review'),
      href: { pathname: '/inventory', params: { filter: 'low' } },
    });
  }
  if (stock && stock.tools_due > 0 && can(role, 'manageInventory') && !locked('stock')) {
    items.push({
      key: 'tools-due',
      title: t('home.attention.toolsDue', { count: stock.tools_due }),
      sub: t('home.attention.toolsDueSub'),
      status: 'due_soon',
      action: t('home.attentionActions.review'),
      href: { pathname: '/inventory', params: { filter: 'tool' } },
    });
  }
  const deliveries = waiting.data?.filter((d) => d.status === 'waiting') ?? [];
  if (deliveries.length > 0) {
    items.push({
      key: 'deliveries-waiting',
      title: t('deliveries.waitingPrices', { count: deliveries.length }),
      sub: t('deliveries.waitingPricesSub'),
      status: 'waiting',
      label: t('deliveries.status.waiting'),
      action: t('home.attentionActions.review'),
      href: deliveries.length === 1 ? { pathname: '/deliveries/[id]', params: { id: deliveries[0]!.id } } : '/deliveries',
    });
  }
  const bills = data.bills;
  if (bills && can(role, 'payBill')) {
    if (bills.overdue_count > 0) {
      items.push({
        key: 'bills-overdue',
        title: t('home.attention.billsOverdue', { count: bills.overdue_count }),
        sub: t('home.attention.billsSub', { amount: formatMoney(bills.overdue_minor) }),
        status: 'overdue',
        action: t('home.attentionActions.pay'),
        href: '/purchases',
      });
    }
    if (bills.due_soon_count > 0) {
      items.push({
        key: 'bills-due',
        title: t('home.attention.billsDue', { count: bills.due_soon_count }),
        sub: t('home.attention.billsSub', { amount: formatMoney(bills.due_soon_minor) }),
        status: 'due_soon',
        action: t('home.attentionActions.pay'),
        href: '/purchases',
      });
    }
  }
  const payroll = data.payroll;
  if (payroll && can(role, 'runPayroll')) {
    // Waiting for approval: only for the owner, who approves (C4).
    if (payroll.pending_period && can(role, 'approvePayroll')) {
      items.push({
        key: 'payroll-approval',
        title: t('home.attention.payrollPending', { month: dates.day(`${payroll.pending_period}-01`, 'MMMM yyyy') }),
        sub: t('home.attention.payrollPendingSub'),
        status: 'pending_approval',
        action: t('home.attentionActions.review'),
        href: '/payroll',
      });
    }
    if (payroll.wps_missing > 0) {
      items.push({
        key: 'wps-missing',
        title: t('home.attention.wpsMissing', { count: payroll.wps_missing }),
        sub: t('home.attention.wpsMissingSub'),
        status: 'due_soon',
        action: t('home.attentionActions.review'),
        href: '/payroll',
      });
    }
  }
  const compliance = data.compliance;
  if (compliance && compliance.attention > 0 && !locked('licences')) {
    items.push({
      key: 'compliance',
      title: t('home.attention.compliance', { count: compliance.attention }),
      sub: COMPLIANCE_ORDER.filter((s) => compliance[s] > 0)
        .map((s) => t('home.attention.compliancePart', { label: t(`compliance.status.${s}`), count: compliance[s] }))
        .join(' · '),
      ...compliancePill(compliance, t),
      action: t('home.attentionActions.renew'),
      href: '/compliance',
    });
  }
  // Shifts closed with no clock-out (D1): the owner or a manager sets the time each person left.
  if (data.missed_clock_outs) {
    items.push({
      key: 'missed-clock-outs',
      title: t('home.attention.missedClockOuts', { count: data.missed_clock_outs }),
      sub: t('home.attention.missedClockOutsSub'),
      status: 'overdue',
      action: t('home.attentionActions.fix'),
      href: '/attendance',
    });
  }
  if (data.hygiene_signed === false && can(role, 'signHygiene') && !locked('licences')) {
    items.push({
      key: 'hygiene',
      title: t('home.attention.hygiene'),
      sub: t('home.attention.hygieneSub'),
      status: 'due_soon',
      action: t('home.attentionActions.review'),
      href: { pathname: '/compliance', params: { tab: 'hygiene' } },
    });
  }
  if (items.length === 0) return null;
  // What is late comes first; the rest keep their order.
  const late = (i: Item) => STATUS_TONE[i.status] === 'error';
  const sorted = [...items.filter(late), ...items.filter((i) => !late(i))];
  const shown = all ? sorted : sorted.slice(0, SHOWN);

  return (
    <View testID="home-attention">
      <ListCard
        title={t('home.needsAttention')}
        actionLabel={sorted.length > SHOWN ? (all ? t('home.showLess') : t('home.showAll', { n: sorted.length })) : undefined}
        onAction={() => setAll(!all)}
      >
        {shown.map((item) => (
          <View key={item.key} style={styles.row} testID={`attention-${item.key}`}>
            <View style={[styles.dot, { backgroundColor: late(item) ? semantic.error.main : semantic.warning.main }]} />
            <View style={styles.flex}>
              <Text weight="semibold">{item.title}</Text>
              <Text variant="small" color="textSecondary">
                {item.label ? `${item.label} · ${item.sub}` : item.sub}
              </Text>
            </View>
            <Button label={item.action} size="md" variant="ghost" onPress={() => router.push(item.href)} testID={`attention-${item.key}-action`} />
          </View>
        ))}
      </ListCard>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  dot: { width: 10, height: 10, borderRadius: 5 },
  flex: { flex: 1, minWidth: 0, gap: 2 },
});

const COMPLIANCE_ORDER = ['expired', 'missing', 'evidence_missing', 'missing_date', 'due_soon'] as const;

/**
 * The compliance line's pill (owner's app check A4): "Expired" only when a date has passed; otherwise the nearest
 * expiry ("Expires in 2 days"), then a record never entered, a missing scan, a missing date.
 */
export function compliancePill(c: NonNullable<Dashboard['compliance']>, t: TFunction): { status: StatusKey; label?: string } {
  if (c.expired > 0) return { status: 'expired' };
  if (c.soonest_days !== null) {
    return {
      status: 'due_soon',
      label: c.soonest_days === 0 ? t('home.attention.expiresToday') : t('home.attention.expiresIn', { count: c.soonest_days }),
    };
  }
  const worst = COMPLIANCE_ORDER.find((s) => c[s] > 0) ?? 'due_soon';
  return { status: DOC_STATUS[worst], label: t(`compliance.status.${worst}`) };
}
