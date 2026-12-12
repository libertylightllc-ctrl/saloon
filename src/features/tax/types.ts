/**
 * Tax by country (brief "global tax", Part B): the shapes of the country profiles, regions and dated rates the database
 * keeps (tax_country_profiles, tax_regions, sales_tax_rates), and of a branch's tax settings. Adding a country is data
 * only: a profile row, its rate rows and a support level.
 */
import type { Minor } from '@/lib/money';

/** What an item is for tax. Every service and product has one; the owner can change it. */
export type TaxCategory = 'hair_service' | 'other_service' | 'product' | 'exempt' | 'voucher';
export const TAX_CATEGORIES: readonly TaxCategory[] = ['hair_service', 'other_service', 'product', 'exempt', 'voucher'];

/** full: tax receipts; unregistered_only: receipts without tax (Saudi Arabia); not_yet: payment records only. */
export type SupportLevel = 'full' | 'unregistered_only' | 'not_yet';

/** Text by language ("en", "ar", "fr"…); English is the fallback. */
export type Words = Record<string, string>;

/** How amounts are written: 1,234.56 (en) · 1.234,56 (eu) · 1 234,56 (space) · 1,23,456.78 (in). */
export type NumberStyle = 'en' | 'eu' | 'space' | 'in';

/** When a sale must carry the customer's details (brief B6). */
export interface TaxThreshold {
  op?: '>=' | '>';
  amount_minor?: number;
  /** Asked when the customer gives a tax number (UAE) or a business asks (EU): no amount. */
  on?: 'customer_tax_id' | 'business_request';
  /** India: not needed when the customer gives a GSTIN. */
  unless?: 'customer_tax_id';
  asks: string[];
  kind: 'details' | 'full_invoice';
}

export interface TaxProfile {
  country_code: string;
  support_level: SupportLevel;
  currency_decimals: number;
  prices_include_tax_default: boolean;
  prices_include_tax_locked: boolean;
  needs_region: boolean;
  document_title: Words;
  unregistered_title: Words | null;
  full_invoice_title: Words;
  tax_id_label: Words | null;
  tax_id_pattern: string | null;
  tax_id_2_label: Words | null;
  tax_id_2_pattern: string | null;
  inclusive_statement: Words | null;
  footer_statement: Words | null;
  /** Australia: "GST-free" beside items without GST. */
  tax_free_mark: Words | null;
  cash_rounding_minor: number | null;
  number_format: NumberStyle;
  receipt_language_default: string;
  receipt_language_2_default: string | null;
  /** India: SAC and HSN codes and a GST rate per item. */
  item_codes: boolean;
  thresholds: TaxThreshold | null;
  registration: { amount_minor: number; period: string; what?: string } | null;
  einvoice_turnover_minor: number | null;
  notes: string | null;
  source_url: string | null;
  last_checked: string | null;
}

export interface TaxRegion {
  country_code: string;
  region_code: string;
  name: string;
  services_taxed_default: boolean;
  default_rate: number | null;
  gst_state_code: string | null;
  /** India's union territories without a legislature: {"SGST": "UTGST"}. */
  code_swap: Record<string, string> | null;
  document_title: Words | null;
  needs_tax_id_2: boolean;
  receipt_language_default: string | null;
  receipt_language_2_default: string | null;
}

export interface SalesTaxRate {
  id?: string;
  country_code: string;
  region_code: string | null;
  tax_code: string;
  label: Words;
  /** A percentage with up to 3 decimals (9.975); null when it comes from elsewhere (rate_source). */
  rate: number | null;
  /** fixed: `rate`; us_combined: the branch's combined US rate; item_gst_half: half the item's GST rate (India). */
  rate_source: 'fixed' | 'us_combined' | 'item_gst_half';
  applies_to: TaxCategory[];
  valid_from: string;
  valid_to: string | null;
  /** The account it is owed on: tax1 (VAT payable) or tax2 (second sales tax payable). */
  ledger: 'tax1' | 'tax2';
  /** Who it is paid to, when a country has several (Canada: CRA, QC, BC…). */
  office: string | null;
  needs_confirmation?: boolean;
  note?: string | null;
}

/** A branch's tax settings (Settings → Tax & receipts). */
export interface BranchTax {
  registered: boolean;
  regionCode: string | null;
  pricesIncludeTax: boolean;
  usCombinedRate: number | null;
  usServicesTaxed: boolean;
  /** The branch's old single tax, used only until a province or state is picked where one is needed. */
  legacy?: { name: string; rateBps: number; name2: string | null; rate2Bps: number } | null;
}

/** One printed tax line: "PST 7% on 20.00 = 1.40". */
export interface TaxLine {
  code: string;
  label: Words;
  rate: number;
  base_minor: Minor;
  amount_minor: Minor;
  ledger: 'tax1' | 'tax2';
  office: string | null;
}
