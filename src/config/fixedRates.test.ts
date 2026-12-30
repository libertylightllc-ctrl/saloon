import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import rates from './fixedRates.json';

test('the fixed rates of the website are the ones the database counts with', () => {
  const sql = readFileSync(join(process.cwd(), 'supabase/migrations/20261125000114_reporting_currency.sql'), 'utf8');
  for (const [currency, rate] of Object.entries(rates)) expect(sql).toContain(`'${currency}', ${rate}, 'fixed'`);
});
