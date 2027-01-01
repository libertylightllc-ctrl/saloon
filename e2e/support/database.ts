/** What no login may do, done in the test database itself: old data from before a rule was closed. */
import { execFileSync } from 'node:child_process';

export function inDatabase(sql: string): string[] {
  return execFileSync('docker', ['exec', 'supabase_db_salon-app', 'psql', '-U', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', sql]).toString().split('\n').filter(Boolean);
}

/** An allergy text from before The Safe Way (migration 253): written as the merge of two customers would. */
export function oldAllergy(customer: string, text: string | null) {
  if (!/^[0-9a-f-]{36}$/.test(customer)) throw new Error('not a customer');
  const words = text === null ? 'null' : `'${text.replace(/'/g, "''")}'`;
  inDatabase(`begin; select set_config('saloqo.keep_customer', '1', true); update public.customers set allergies = ${words}, risk_flags = array_append(array_remove(risk_flags, 'allergy'), 'allergy') where id = '${customer}'; commit;`);
}
