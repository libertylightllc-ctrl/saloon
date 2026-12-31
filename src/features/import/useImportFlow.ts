/**
 * The steps of one import: choose, match, names, preview, run, done. Opening balances (Release 5B) have two more: a few
 * questions about the whole file, and the total before saving. Nothing is saved before "Import".
 */
import { useOffersDay } from '@/features/customers/offers';
import type { BusinessDate } from '@/lib/dates';
import { formatInTimeZone } from 'date-fns-tz';
import { useEffect, useMemo, useRef, useState } from 'react';

import { decimalsOf, type CurrencyCode } from '@/lib/money';

import { importCalls, previewRows, useRefreshAfterImport, type ImportHeader, type ImportTarget, type Source } from './api';
import { BALANCE_NEEDS, isBalance } from './balanceColumns';
import { balanceTotal } from './balanceRows';
import { FIELDS, guessKind, matchColumns, type Field, type ImportKind, type Match } from './columns';
import { fileMark, forgetAnswers, saveAnswers, savedAnswers, stayAwake } from './device';
import { answerKey, isOpen, keepAsked, leftOut, planRows, questions, tally, toCheck, toSend, unknownNames, type Answer, type Answers, type ImportLists, type PlannedRow, type Reason, type RowResult, type Setup, type Topic } from './plan';
import { ImportFileError, readImportFile, type FileProblem, type Table } from './readFile';
import { batches } from './rows';
import { runImport, type Progress } from './run';
import { useBalanceAnswers } from './useBalanceAnswers';
import { dayOrder, readCurrency } from './values';

export type Step = 'choose' | 'match' | 'about' | 'names' | 'preview' | 'total' | 'run' | 'done';
export type ChooseProblem = FileProblem | 'other_running' | 'answers_gone' | 'not_contacts';
export interface Outcome {
  importId: string;
  counts: Record<string, number>;
  out: { row: PlannedRow; reason: Reason }[];
  rooms: number;
}
interface Sending {
  table: Table;
  mark: string;
  given: { source: Source; setup: Setup; offersOk: boolean; answers: Answers; results: ReadonlyMap<number, RowResult>; now: string };
}
/** An import of this salon that is half done; `file_mark` is unknown to the team. */
export type HalfDone = { file_mark?: string | null } | null | undefined;

const column = (table: Table, fields: readonly (Field | null)[], field: Field) => {
  const at = fields.indexOf(field);
  return at < 0 ? [] : table.rows.map((r) => r[at] ?? '');
};
/** The columns with money in them: another currency there stops the import. */
const MONEY: readonly Field[] = ['price', 'cost', 'sellPrice', 'balance', 'value'];

export function useImportFlow(target: ImportTarget, lists: ImportLists, halfDone: HalfDone, start: { source: Source; kind?: ImportKind; bytes?: Uint8Array }) {
  const refresh = useRefreshAfterImport();
  const [step, setStep] = useState<Step>('choose');
  const [source, setSource] = useState<Source>(start.source);
  const [reading, setReading] = useState(false);
  const [problem, setProblem] = useState<ChooseProblem | null>(null);
  const [table, setTable] = useState<Table | null>(null);
  const [mark, setMark] = useState('');
  const [kind, setKindState] = useState<ImportKind | null>(null);
  const [fields, setFields] = useState<(Field | null)[]>([]);
  const [refused, setRefused] = useState<Match['refused']>([]);
  const [order, setOrder] = useState<Setup['order'] | null>(null);
  const [category, setCategory] = useState('');
  const [chosen, setChosen] = useState<Pick<Setup, 'services' | 'staff'>>({ services: {}, staff: {} });
  const [offersOk, setOffersOk] = useState(false);
  // The day of their yes, once that is kept (The Safe Way).
  const offersDay = useOffersDay();
  const [offersOn, setOffersOn] = useState<BusinessDate | ''>('');
  const [now, setNow] = useState('');
  const [planned, setPlanned] = useState<PlannedRow[]>([]);
  const [results, setResults] = useState<ReadonlyMap<number, RowResult>>(new Map());
  const [answers, setAnswers] = useState<Answers>({});
  const [checking, setChecking] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const checked = useRef(new Map<number, string>());
  const busy = useRef(false);
  const last = useRef<Sending | null>(null);
  const decimals = decimalsOf(lists.currency as CurrencyCode);

  // ── What the file says ──────────────────────────────────────────────────────────────────────────────────────────
  const dates = useMemo(() => (table ? [...column(table, fields, 'date'), ...column(table, fields, 'birthday'), ...column(table, fields, 'ends')] : []), [table, fields]);
  const guessedOrder = useMemo(() => dayOrder(dates), [dates]);
  const askOrder = guessedOrder === 'ask';
  const currency = useMemo(() => {
    if (!table) return null;
    const said = MONEY.filter((f) => fields.includes(f))
      .flatMap((f) => [table.headings[fields.indexOf(f)] ?? '', ...column(table, fields, f).slice(0, 500)]).map(readCurrency).filter((c): c is string => c !== null);
    return said.find((c) => c !== lists.currency) ?? said[0] ?? null;
  }, [table, fields, lists.currency]);
  const has = (f: Field) => fields.includes(f);
  const needs: 'service' | 'price' | 'name' | 'date' | 'product' | 'qty' | 'balance' | 'visits' | null = !kind ? null
    : isBalance(kind) ? ((BALANCE_NEEDS[kind].find((f) => !(has(f) || (f === 'name' && (has('firstName') || has('lastName'))))) ?? null) as 'qty' | null)
    : kind === 'services' ? (!has('service') ? 'service' : !has('price') ? 'price' : null)
      : !(has('name') || has('firstName') || has('lastName')) ? 'name' : kind === 'bookings' && !has('date') ? 'date' : null;
  const plain = (k: ImportKind): Setup => ({ kind: k, fields, order: order ?? (askOrder || !guessedOrder ? 'dmy' : guessedOrder), category, ...chosen, ...(offersOk && offersOn ? { offersOn } : {}) });
  const balance = useBalanceAnswers(table, isBalance(kind) ? plain(kind) : null, lists, decimals);
  const setup = (k: ImportKind) => balance.within(plain(k));
  const header = (k: ImportKind): ImportHeader => ({ kind: k, source, rows: table?.rows.length ?? 0, mark, currency, offersOk, options: setup(k).options });

  const match = (t: Table, k: ImportKind) => {
    const m = matchColumns(k, t.headings, t.rows);
    setKindState(k);
    setFields(m.fields);
    setRefused(m.refused);
    setOrder(null);
    balance.clear();
  };

  const setField = (at: number, field: Field | null) => setFields((all) => all.map((f, i) => (i === at ? field : f === field ? null : f)));

  const names = useMemo(() => (table && (kind === 'bookings' || kind === 'packages') && now ? unknownNames(table, { kind, fields, order: order ?? 'dmy', category, services: {}, staff: {} }, lists, now) : { services: [], staff: [] }), [table, kind, fields, order, category, lists, now]);

  /** From Match: the questions about the whole file first, then names. */
  const toAbout = () => (balance.asked.length ? setStep('about') : toNames());

  /** Names if any is unknown (or a cost or a value is missing), then the check. */
  const toNames = () => {
    if (!table || !kind) return;
    const at = formatInTimeZone(new Date(), lists.timezone, 'yyyy-MM-dd HH:mm');
    const fixed = setup(kind);
    setOrder(fixed.order);
    setNow(at);
    const unknown = unknownNames(table, fixed, lists, at);
    if (unknown.services.length || unknown.staff.length || balance.more(fixed)) setStep('names');
    else void toPreview(at, fixed);
  };

  const toPreview = async (at = now, fixed = kind ? setup(kind) : null) => {
    if (!table || !fixed) return;
    const rows = planRows(table, fixed, lists, at, decimals);
    checked.current = new Map();
    setPlanned(rows);
    setResults(new Map());
    setAnswers({});
    setStep('preview');
    await check(rows, new Map(), {}, fixed.kind);
  };

  /** Asks the database about the rows it has not seen as they are now. Gives back everything known, or null. */
  const check = async (rows: PlannedRow[], before: ReadonlyMap<number, RowResult>, said: Answers, k: ImportKind) => {
    const left = toCheck(rows, before, said, checked.current);
    if (!left.length) return before;
    setError(null);
    setChecking({ done: 0, total: left.length });
    const next = new Map(before);
    try {
      for (const batch of batches(left)) {
        for (const r of await previewRows(target, header(k), batch.map((b) => b.payload))) next.set(r.row, keepAsked(before.get(r.row), r));
        for (const b of batch) checked.current.set(b.row, b.mark);
        setChecking((c) => c && { ...c, done: c.done + batch.length });
      }
      setResults(next);
      return next;
    } catch (e) {
      setError(e);
      return null;
    } finally {
      setChecking(null);
    }
  };

  const answer = (rows: readonly number[], topic: Topic, value: Answer) =>
    setAnswers((all) => ({ ...all, ...Object.fromEntries(rows.map((r) => [answerKey(r, topic), value])) }));

  const send = async (t: Table, print: string, s: Sending['given']) => {
    if (busy.current) return;
    busy.current = true;
    last.current = { table: t, mark: print, given: s };
    const rows = planRows(t, s.setup, lists, s.now, decimals);
    setPlanned(rows);
    setStep('run');
    setError(null);
    saveAnswers(target.branchId, {
      mark: print, source: s.source, setup: s.setup, offersOk: s.offersOk, answers: s.answers, now: s.now,
      // No names: only which row, what was found and whose record it is.
      results: [...s.results.values()].map((r) => ({ row: r.row, result: r.result, reason: r.reason, customer_id: r.customer_id, ...(r.asked === undefined ? {} : { asked: '' }) })),
    });
    const release = await stayAwake();
    try {
      const done = await runImport(importCalls(target, { kind: s.setup.kind, source: s.source, rows: t.rows.length, mark: print, currency, offersOk: s.offersOk, options: s.setup.options }), toSend(rows, s.results, s.answers), setProgress);
      const late = done.refused.flatMap((r) => {
        const row = rows[r.row - 1];
        return row ? [{ row, reason: r.reason ?? (r.result === 'ask' ? (r.customer_id ? 'same_phone' : 'other_price') : 'not_saved') }] : [];
      });
      setOutcome({ importId: done.importId, counts: done.counts, out: [...leftOut(rows, s.results, s.answers), ...late].sort((a, b) => a.row.row - b.row.row), rooms: [...s.results.values()].filter((r) => r.needs_room).length });
      forgetAnswers(target.branchId);
      setStep('done');
      void refresh();
    } catch (e) {
      setError(e);
    } finally {
      release();
      busy.current = false;
    }
  };

  /** A chosen file: its rows and what is in it; or straight on, when it is the one that stopped half way. */
  const read = async (bytes: Uint8Array, given?: Table) => {
    setReading(true);
    setProblem(null);
    setError(null);
    try {
      const t = given ?? (await readImportFile(bytes, lists.country_code));
      if (source === 'contacts' && !given && t.kind !== 'vcf') return setProblem('not_contacts');
      const print = await fileMark(bytes);
      setTable(t);
      setMark(print);
      if (halfDone) {
        const saved = savedAnswers(target.branchId, print);
        if (halfDone.file_mark && halfDone.file_mark !== print) return setProblem('other_running');
        if (!saved) return setProblem(halfDone.file_mark ? 'answers_gone' : 'other_running');
        return await send(t, print, { source: saved.source, setup: saved.setup, offersOk: saved.offersOk, answers: saved.answers, results: new Map(saved.results.map((r) => [r.row, r])), now: saved.now });
      }
      // Opened from Stock, Gift Cards or Packages: that is what it is.
      const k = source === 'contacts' || t.kind === 'vcf' ? 'customers' : isBalance(start.kind) ? start.kind : (guessKind(t.headings, Boolean(lists.balances)) ?? start.kind ?? null);
      if (k) match(t, k);
      else setKindState(null);
    } catch (e) {
      setTable(null);
      if (e instanceof ImportFileError) setProblem(e.problem);
      else setError(e);
    } finally {
      setReading(false);
    }
  };

  // The team's copy of a salon's file is open already.
  const given = useRef(start.bytes);
  useEffect(() => {
    const bytes = given.current;
    given.current = undefined;
    if (bytes) void read(bytes);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Import: checks what the answers changed, and starts when nothing is open any more. Balances show their total first. */
  const go = async () => {
    if (!table || !kind) return;
    const known = await check(planned, results, answers, kind);
    if (!known || questions(planned, known, answers).some((q) => isOpen(q, answers))) return;
    if (isBalance(kind) && step !== 'total') return setStep('total');
    await send(table, mark, { source, setup: setup(kind), offersOk, answers, results: known, now });
  };

  /** After a stop: from the last saved row. */
  const retry = () => last.current && send(last.current.table, last.current.mark, last.current.given);

  const restart = () => {
    if (start.bytes) {
      // The same file may hold services too: back to its first step.
      setStep('choose');
      setOutcome(null);
      setProgress(null);
      return;
    }
    setStep('choose');
    setTable(null);
    setKindState(null);
    setProblem(null);
    setError(null);
    setOutcome(null);
    setProgress(null);
    setOffersOk(false);
    setOffersOn('');
    setChosen({ services: {}, staff: {} });
    setCategory('');
    balance.clear();
  };

  const rowsToSend = useMemo(() => toSend(planned, results, answers), [planned, results, answers]);
  return {
    step, setStep, source, setSource, reading, problem, setProblem, setError, table, kind,
    setKind: (k: ImportKind) => table && match(table, k),
    fields, setField, choices: kind ? FIELDS[kind] : [], refused, needs,
    askOrder, order, setOrder, dates, currency, category, setCategory, chosen, setChosen, offersOk, setOffersOk, offersDay, offersOn, setOffersOn, names,
    offers: table && kind === 'customers' ? column(table, fields, 'offers') : [],
    phones: table ? column(table, fields, 'phone') : [], codes: table ? column(table, fields, 'dialCode') : [],
    planned, results, answers, answer, checking, error, progress, outcome, now, lists, target,
    questions: useMemo(() => questions(planned, results, answers), [planned, results, answers]),
    outs: useMemo(() => leftOut(planned, results, answers), [planned, results, answers]),
    tally: useMemo(() => tally(planned, results, answers), [planned, results, answers]),
    sending: rowsToSend.length,
    total: useMemo(() => (isBalance(kind) ? balanceTotal(kind, planned, results, rowsToSend) : null), [kind, planned, results, rowsToSend]),
    balance,
    fixedKind: isBalance(start.kind) ? start.kind : null,
    read, toAbout, toNames, toPreview: () => toPreview(), go, retry, restart,
  };
}
export type ImportFlowState = ReturnType<typeof useImportFlow>;
