/**
 * A sale has one number: the one on its receipt ("DT-000001"), in every list and message. Sales from before receipts had
 * numbers keep the salon's running number ("Sale #1001").
 */
import type { TFunction } from 'i18next';

interface Numbered {
  number: number;
  receipt_no?: string | null;
}

/** Inside a sentence: "DT-000001", or "#1001". */
export const saleNo = (s: Numbered): string => s.receipt_no || `#${s.number}`;

/** By itself, as a title: "DT-000001", or "Sale #1001". */
export const saleTitle = (s: Numbered, t: TFunction): string => s.receipt_no || t('sales.number', { number: s.number });
