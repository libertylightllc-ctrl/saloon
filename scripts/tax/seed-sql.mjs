// Writes the tax seed migration from src/features/tax/data/seed.json, the same file the Part C tests read, so the
// database starts with exactly the rates the tests check. Run: node scripts/tax/seed-sql.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const seed = JSON.parse(readFileSync(new URL('../../src/features/tax/data/seed.json', import.meta.url)));
const OUT = new URL('../../supabase/migrations/20261212000143_tax_seed.sql', import.meta.url);

const q = (v) => (v === null || v === undefined ? 'null' : `'${String(v).replace(/'/g, "''")}'`);
const j = (v) => (v === null || v === undefined ? 'null' : `${q(JSON.stringify(v))}::jsonb`);
const b = (v) => (v ? 'true' : 'false');
const n = (v) => (v === null || v === undefined ? 'null' : String(v));
const arr = (v) => `array[${v.map(q).join(', ')}]::text[]`;

const P = ['country_code', 'support_level', 'currency_decimals', 'prices_include_tax_default', 'prices_include_tax_locked',
  'needs_region', 'document_title', 'unregistered_title', 'full_invoice_title', 'tax_id_label', 'tax_id_pattern',
  'tax_id_2_label', 'tax_id_2_pattern', 'inclusive_statement', 'footer_statement', 'tax_free_mark', 'cash_rounding_minor',
  'number_format', 'receipt_language_default', 'receipt_language_2_default', 'item_codes', 'thresholds', 'registration',
  'einvoice_turnover_minor', 'notes', 'source_url', 'last_checked'];
const JSONB = new Set(['document_title', 'unregistered_title', 'full_invoice_title', 'tax_id_label', 'tax_id_2_label',
  'inclusive_statement', 'footer_statement', 'tax_free_mark', 'thresholds', 'registration', 'code_swap']);
const BOOL = new Set(['prices_include_tax_default', 'prices_include_tax_locked', 'needs_region', 'item_codes',
  'services_taxed_default', 'needs_tax_id_2', 'needs_confirmation']);
const NUM = new Set(['currency_decimals', 'cash_rounding_minor', 'einvoice_turnover_minor', 'default_rate', 'rate']);
const val = (k, v) => (JSONB.has(k) ? j(v) : BOOL.has(k) ? b(v) : NUM.has(k) ? n(v) : q(v));

const R = ['country_code', 'region_code', 'name', 'services_taxed_default', 'default_rate', 'gst_state_code', 'code_swap',
  'document_title', 'needs_tax_id_2', 'receipt_language_default', 'receipt_language_2_default'];
const T = ['country_code', 'region_code', 'tax_code', 'label', 'rate', 'rate_source', 'applies_to', 'valid_from', 'valid_to',
  'ledger', 'office', 'needs_confirmation', 'note'];

const rows = (cols, list, fmt) => list.map((r) => `  (${cols.map((c) => fmt(c, r[c])).join(', ')})`).join(',\n');
const sql = `-- Tax data as checked on 12 Dec 2026 (brief B4, B7), written by scripts/tax/seed-sql.mjs from
-- src/features/tax/data/seed.json (the file the 37 Part C tests run on). Later changes go through the platform
-- console (Settings → Tax), which end-dates a rate and adds the new one, or a new migration.

insert into public.tax_country_profiles (${P.join(', ')}) values
${rows(P, seed.profiles, val)};

insert into public.tax_regions (${R.join(', ')}) values
${rows(R, seed.regions, val)};

insert into public.sales_tax_rates (${T.join(', ')}) values
${rows(T, seed.rates, (k, v) => (k === 'label' ? j(v) : k === 'applies_to' ? arr(v) : val(k, v)))};
`;
writeFileSync(OUT, sql);
console.log(`profiles ${seed.profiles.length}, regions ${seed.regions.length}, rates ${seed.rates.length}`);
