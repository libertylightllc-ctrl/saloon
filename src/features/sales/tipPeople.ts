/** Whose the tip of a sale is, when a bather and a groomer shared a pet service (Release 6B). Pure; tested. */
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
  if (!pairs.length || sale.tip_minor <= 0 || !first) return { pairs, names, people: [], choice: null };
  const people = [{ name: names.get(first) ?? '…', amount: sale.tip_minor - (second ? sale.tip_bather_minor : 0) }];
  if (second) people.push({ name: names.get(second) ?? '…', amount: sale.tip_bather_minor });
  const choice: TipChoice = second ? { kind: 'split', groomerId: first, batherId: second, batherMinor: sale.tip_bather_minor } : { kind: 'person', id: first };
  return { pairs, names, people, choice };
}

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
