/**
 * Sends the rows, 200 at a time. A lost connection is waited out: the database remembers the last row it saved, and a
 * row it already has is never saved twice, so sending a batch again is safe.
 */
import { errorCode } from '@/lib/errors';

import type { RowResult, SendRow } from './plan';
import { BATCH, batches } from './rows';

export interface ImportCalls {
  start: () => Promise<{ import_id: string; next_row: number }>;
  add: (importId: string, rows: Record<string, unknown>[]) => Promise<RowResult[]>;
  /** Resolves too when it was finished already (its answer was lost on the way). */
  finish: (importId: string) => Promise<Record<string, number>>;
}
export interface Progress {
  importId: string;
  /** Rows of the file dealt with so far. */
  row: number;
  waiting: boolean;
}

/** A server that stays busy is a fault to show; a connection may take a while to come back. */
const BUSY_TRIES = 6;
const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Tries again after 2, 4, 8, 16 and then every 30 seconds, for as long as the page is open. */
export async function untilOnline<T>(call: () => Promise<T>, onWait: (waiting: boolean) => void, stopped: () => boolean, wait = pause): Promise<T> {
  for (let tries = 1; ; tries++) {
    try {
      const value = await call();
      if (tries > 1) onWait(false);
      return value;
    } catch (e) {
      const code = errorCode(e);
      if (stopped() || !(code === 'no_internet' || (code === 'server_busy' && tries < BUSY_TRIES))) throw e;
      onWait(true);
      await wait(Math.min(2 ** tries, 30) * 1000);
      if (stopped()) throw e;
    }
  }
}

export async function runImport(
  calls: ImportCalls,
  rows: readonly SendRow[],
  onProgress: (p: Progress) => void,
  stopped: () => boolean = () => false,
  wait = pause,
): Promise<{ importId: string; counts: Record<string, number>; refused: RowResult[] }> {
  let at: Progress = { importId: '', row: 0, waiting: false };
  const tell = (next: Partial<Progress>) => onProgress((at = { ...at, ...next }));
  const online = <T,>(call: () => Promise<T>) => untilOnline(call, (waiting) => tell({ waiting }), stopped, wait);
  const { import_id: id, next_row: next } = await online(calls.start);
  tell({ importId: id, row: next - 1 });
  const refused: RowResult[] = [];
  // Carrying on: the last batch once more, in case the page closed in the middle of its questions.
  const from = rows.findIndex((r) => r.row >= next);
  const left = next === 1 ? rows : rows.slice(Math.max(0, (from < 0 ? rows.length : from) - BATCH));
  for (const batch of batches(left)) {
    const results = await online(() => calls.add(id, batch.map((r) => r.payload)));
    // The same person as an earlier row: now the database can say who she is.
    const asked = results.flatMap((r) => {
      const sent = batch.find((b) => b.row === r.row);
      if (r.result !== 'ask' || !sent?.mergeOnAsk || !r.customer_id) return [];
      const decided = { decision: 'merge', customer_id: r.customer_id };
      const customer = sent.payload.customer as object | undefined;
      return [{ ...sent.payload, ...(customer ? { customer: { ...customer, ...decided } } : decided) }];
    });
    const again = asked.length ? await online(() => calls.add(id, asked)) : [];
    const last = new Map([...results, ...again].map((r) => [r.row, r]));
    refused.push(...[...last.values()].filter((r) => r.result === 'ask' || r.result === 'clash' || r.result === 'problem'));
    tell({ row: batch[batch.length - 1]!.row });
    if (stopped()) throw new Error('stopped');
  }
  const counts = await online(() => calls.finish(id));
  return { importId: id, counts, refused };
}
