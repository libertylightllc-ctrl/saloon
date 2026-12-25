/** Whose the tip of a sale is: one person's, or a bather's and a groomer's who shared a pet service. Pure; tested. */
import type { TipChoice, TipPair } from '@/features/sale/pairLines';
import type { Minor } from '@/lib/money';

import type { StaffName } from './staff';

export interface TipSale {
  tip_minor: Minor;
  tip_employee_id: string | null;
  tip_bather_id: string | null;
  tip_bather_minor: Minor;
  sale_lines: { employee_id: string | null; employees: StaffName; sale_line_shares?: { employee_id: string; employees: StaffName } | null }[];
  refunds: { tip_minor: Minor }[];
  tip_person?: StaffName;
  /** When the owner gave a tip without a name to someone; empty on every other sale. */
  tip_given_at?: string | null;
}

/** The two people of each shared line, once each; and everyone's name. */
export function tipOfSale(sale: TipSale): { pairs: TipPair[]; names: Map<string, string>; people: { name: string; amount: Minor }[]; choice: TipChoice | null } {
  const names = new Map<string, string>();
  const pairs: TipPair[] = [];
  for (const l of sale.sale_lines) {
    const bath = l.sale_line_shares;
    if (!bath || !l.employee_id) continue;
    names.set(l.employee_id, l.employees?.full_name ?? '…');
    names.set(bath.employee_id, bath.employees?.full_name ?? '…');
    if (!pairs.some((p) => p.groomerId === l.employee_id && p.batherId === bath.employee_id)) pairs.push({ groomerId: l.employee_id, batherId: bath.employee_id });
  }
  const { tip_employee_id: first, tip_bather_id: second } = sale;
  if (sale.tip_minor <= 0 || !first) return { pairs, names, people: [], choice: null };
  // An ordinary sale: one person has it, and it stays theirs (movableTip: one the owner gave them afterwards).
  if (!pairs.length) return { pairs, names, people: [{ name: sale.tip_person?.full_name ?? '…', amount: sale.tip_minor }], choice: null };
  const people = [{ name: names.get(first) ?? '…', amount: sale.tip_minor - (second ? sale.tip_bather_minor : 0) }];
  if (second) people.push({ name: names.get(second) ?? '…', amount: sale.tip_bather_minor });
  const choice: TipChoice = second ? { kind: 'split', groomerId: first, batherId: second, batherMinor: sale.tip_bather_minor } : { kind: 'person', id: first };
  return { pairs, names, people, choice };
}

const leftOf = (sale: TipSale): Minor => sale.tip_minor - sale.refunds.reduce((n, r) => n + r.tip_minor, 0);

/** A tip nobody was chosen for: what is left of it after refunds, else 0. The owner gives it to someone. */
export const unnamedTip = (sale: TipSale): Minor => (sale.tip_employee_id || sale.tip_minor <= 0 ? 0 : leftOf(sale));

/** One the owner gave to someone afterwards: what is left of it, else 0. The owner can still move it (the server checks payouts). */
export const movableTip = (sale: TipSale): Minor => (sale.tip_employee_id && sale.tip_given_at && !sale.tip_bather_id ? leftOf(sale) : 0);

/** A manager or the owner may still change it: not once some of it was given back (the server checks payouts). */
export const canChangeTip = (sale: TipSale, role: string) =>
  (role === 'owner' || role === 'manager') && sale.tip_minor > 0 && tipOfSale(sale).pairs.length > 0 && !sale.refunds.some((r) => r.tip_minor > 0);

/** What set_sale_tip is sent: always a groomer and a bather who worked together, and the bather's part. */
export function tipChange(choice: TipChoice, pairs: readonly TipPair[], tip: Minor, half: Minor) {
  if (choice.kind === 'split') return { tip_employee_id: choice.groomerId, tip_bather_id: choice.batherId, tip_bather_minor: choice.batherMinor ?? half };
  const asBather = pairs.find((p) => p.batherId === choice.id);
  const pair = pairs.find((p) => p.groomerId === choice.id) ?? asBather!;
  return { tip_employee_id: pair.groomerId, tip_bather_id: pair.batherId, tip_bather_minor: pair.groomerId === choice.id ? 0 : tip };
}
