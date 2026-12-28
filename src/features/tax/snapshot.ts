/**
 * What a receipt, full tax invoice or credit note printed, frozen with it by the database (tax_snapshot_of in migration
 * 144, refund_sale and issue_tax_invoice in 145). Receipts are always drawn from this copy, never from today's settings,
 * so a reprint is the same document (brief "How to work" 3).
 */
import type { TaxMode } from './engine';
import type { NumberStyle, TaxLine, Words } from './types';
import type { SaleBenefits } from '@/features/sales/api';

export interface SnapshotSeller {
  business_name: string;
  trade_name: string;
  legal_name: string | null;
  branch_name: string;
  address: string | null;
  phone: string | null;
  tax_ids: { label: Words; value: string }[];
  licence_label?: string | null;
  licence_number?: string | null;
}

export interface SnapshotBuyer {
  name: string;
  address?: string;
  tax_id?: string;
  state?: string;
  contact?: string;
  payment_terms?: string;
}

/** A tax line as frozen: amounts negative on a credit note. */
export type SnapshotTax = Omit<TaxLine, 'label'> & { label: Words };

interface Common {
  v: 1;
  inclusive: boolean;
  country: string;
  currency: string;
  decimals: number;
  number_format: NumberStyle;
  date: string;
  time_zone: string;
  language: string;
  language_2: string | null;
  title: { words: Words } | { key: string };
  seller: SnapshotSeller;
  taxes: SnapshotTax[];
}

export interface ReceiptSnapshot extends Common {
  kind: 'receipt' | 'full_invoice';
  mode: TaxMode;
  legacy?: boolean;
  region: string | null;
  region_name: string | null;
  gst_state_code: string | null;
  receipt_no: string;
  statement: Words | null;
  footer_statement: Words | null;
  tax_free_mark: Words | null;
  item_codes: boolean;
  notice: 'not_supported' | null;
  subtotal: number;
  discount: number;
  taxable: number;
  tax: number;
  total_before_tip: number;
  tip: number;
  total: number;
  cash_rounding: number;
  gift_card: number;
  deposit: number;
  gift_card_code: string | null;
  gift_cards_sold: { code: string; amount_minor: number; expires_on?: string | null }[];
  /** What was left on the gift card that paid (from migration 189 on). */
  gift_card_left?: number | null;
  /** Release 3: what the customer has left after the sale (packages, memberships, stamps, points). */
  benefits?: SaleBenefits;
  /** A full tax invoice: its version and the customer's details. */
  version?: number;
  buyer?: SnapshotBuyer;
  /** The bill of a visit from an earlier day, made later: the day of the visit (from migration 242 on). */
  visit_date?: string;
}

export interface CreditNoteSnapshot extends Common {
  kind: 'credit_note';
  credit_note_no: string;
  original_receipt_no: string;
  original_date: string;
  reason: string;
  method: string;
  amount: number;
  tip: number;
}

export type DocumentSnapshot = ReceiptSnapshot | CreditNoteSnapshot;

/** A sale's or refund's frozen copy, when it has one (older sales print as before). */
export function snapshotOf(value: unknown): DocumentSnapshot | null {
  if (!value || typeof value !== 'object') return null;
  const s = value as Partial<DocumentSnapshot>;
  return s.v === 1 && (s.kind === 'receipt' || s.kind === 'full_invoice' || s.kind === 'credit_note') ? (s as DocumentSnapshot) : null;
}
