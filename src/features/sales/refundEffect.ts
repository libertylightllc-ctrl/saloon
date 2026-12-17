/**
 * What a refund took back from one stylist (owner's app check E7), worked out as payroll does (commission_for and
 * pay_extras): the commission on their lines in the refunded part without the tip, and the tip's share when the tip
 * was theirs. The figures are shown on their own sale, read only. A package session or membership visit is never given
 * back, so its commission stays; nor does money given back on a package's unused sessions or a membership month take
 * any (Release 3).
 */
export interface RefundEffect {
  commission_minor: number;
  /** Null when the sale's tip is not theirs (or there was none). */
  tip_minor: number | null;
}

interface SaleForEffect {
  total_minor: number;
  tip_minor: number;
  tip_employee_id: string | null;
  sale_lines: { employee_id: string | null; commission_minor: number; kind?: string }[];
}

/** Lines whose commission a refund never takes back: sessions and visits used (Release 3). */
const KEPT = ['package_use', 'membership_use'];

export function refundEffect(
  sale: SaleForEffect,
  refund: {
    amount_minor: number;
    tip_minor: number;
    customer_package_id?: string | null;
    membership_period_id?: string | null;
  },
  employeeId: string,
): RefundEffect {
  const mine = sale.sale_lines
    .filter((l) => l.employee_id === employeeId && !KEPT.includes(l.kind ?? ''))
    .reduce((n, l) => n + l.commission_minor, 0);
  const base = sale.total_minor - sale.tip_minor;
  const prepaid = !!(refund.customer_package_id || refund.membership_period_id);
  const commission = base > 0 && !prepaid ? Math.round((mine * (refund.amount_minor - refund.tip_minor)) / base) : 0;
  return {
    commission_minor: commission,
    tip_minor: sale.tip_minor > 0 && sale.tip_employee_id === employeeId ? refund.tip_minor : null,
  };
}
