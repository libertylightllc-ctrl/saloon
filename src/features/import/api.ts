/**
 * Bring Your Data (Release 5): the salon's imports and the files it gave the Saloqo team. Every change goes through a
 * database function; only the owner reads these.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Crypto from 'expo-crypto';

import { useWorkspace } from '@/features/auth/session';
import { keys } from '@/features/live/useLiveSync';
import type { Tables } from '@/lib/database.types';
import { errorCode } from '@/lib/errors';
import { asJson, supabase } from '@/lib/supabase';

import type { BalanceLists, BalanceOptions } from './balanceRows';
import type { ImportKind } from './columns';
import type { ImportLists, RowResult } from './plan';
import type { ImportCalls } from './run';

export type Source = 'fresha' | 'booksy' | 'file' | 'contacts';
export type ImportCounts = Record<string, number> & { undo?: Record<string, number> };
export type Import = Omit<Tables<'imports'>, 'counts' | 'kind' | 'source' | 'status' | 'options'> & {
  kind: ImportKind;
  options: BalanceOptions;
  source: Source;
  status: 'running' | 'done' | 'undone';
  counts: ImportCounts;
};
export type RequestStatus = 'waiting' | 'working' | 'done' | 'returned' | 'taken_back' | 'expired';
export type ImportRequest = Omit<Tables<'import_requests'>, 'status' | 'about' | 'source'> & {
  status: RequestStatus;
  about: ImportKind | 'other';
  source: Source;
  import_file_reads: { id: string; admin_name: string; read_at: string }[];
};

/** Where the rows go: the owner's own branch, or a salon that gave the team a file. */
export interface ImportTarget {
  branchId: string;
  requestId?: string;
}

const rpc = async <T,>(call: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> => {
  const { data, error } = await call;
  if (error) throw error;
  return data as T;
};

export function useImports() {
  const { business } = useWorkspace();
  return useQuery({
    queryKey: [...keys.imports(business.id), 'list'],
    queryFn: () => rpc<Import[]>(supabase.from('imports').select('*').eq('business_id', business.id).order('created_at', { ascending: false }).limit(50)),
  });
}

export function useImportRequests() {
  const { business } = useWorkspace();
  return useQuery({
    queryKey: [...keys.imports(business.id), 'requests'],
    queryFn: () =>
      rpc<ImportRequest[]>(
        supabase.from('import_requests').select('*, import_file_reads(id, admin_name, read_at)').eq('business_id', business.id)
          .order('created_at', { ascending: false }).order('read_at', { referencedTable: 'import_file_reads' }).limit(20),
      ),
  });
}

export function useImportLists(target: ImportTarget) {
  return useQuery({
    queryKey: ['import-lists', target.branchId, target.requestId ?? ''],
    queryFn: () => rpc<ImportLists>(supabase.rpc('import_lists', { p_branch: target.branchId, p_request: target.requestId })),
    staleTime: 0,
  });
}

/** Stock, gift cards and packages: what the salon has and charges. Only the owner, for the salon's own branch. */
export function useBalanceLists(branchId: string) {
  return useQuery({
    queryKey: ['import-lists', branchId, 'balances'],
    queryFn: () => rpc<BalanceLists>(supabase.rpc('import_balance_lists', { p_branch: branchId })),
    staleTime: 0,
  });
}

export interface ImportHeader {
  kind: ImportKind;
  source: Source;
  rows: number;
  /** A fingerprint of the file, to know the same file again; never its name. */
  mark: string;
  currency: string | null;
  offersOk: boolean;
  /** Opening balances: the owner's answers for the whole file. */
  options?: BalanceOptions;
}
const head = (t: ImportTarget, h: ImportHeader) =>
  asJson({ branch_id: t.branchId, request_id: t.requestId ?? null, kind: h.kind, source: h.source, rows: h.rows, file_mark: h.mark, currency: h.currency, offers_ok: h.offersOk, ...(h.options ? { options: h.options } : {}) });

/** Runs the rows and undoes them at once: only the answers come back. */
export const previewRows = (t: ImportTarget, h: ImportHeader, rows: Record<string, unknown>[]) =>
  rpc<RowResult[]>(supabase.rpc('import_preview', { p: head(t, h), p_rows: asJson(rows) }));

export const importCalls = (t: ImportTarget, h: ImportHeader): ImportCalls => ({
  start: () => rpc(supabase.rpc('import_start', { p: head(t, h) })),
  add: (id, rows) => rpc(supabase.rpc('import_rows_add', { p_import: id, p_rows: asJson(rows) })),
  finish: async (id) => {
    try {
      return await finishImport(id);
    } catch (e) {
      // Finished already: its answer was lost with the connection.
      if (errorCode(e) !== 'invalid_status') throw e;
      return rpc<{ counts: Record<string, number> }>(supabase.from('imports').select('counts').eq('id', id).single()).then((r) => r.counts);
    }
  },
});
export const finishImport = (id: string) => rpc<Record<string, number>>(supabase.rpc('import_finish', { p_import: id }));

/** An import changes customers, services and the calendar. */
export function useRefreshAfterImport() {
  const client = useQueryClient();
  return () => client.invalidateQueries();
}

export function useFinishImport() {
  const refresh = useRefreshAfterImport();
  return useMutation({ mutationFn: finishImport, onSuccess: refresh });
}
export function useUndoImport() {
  const refresh = useRefreshAfterImport();
  return useMutation({ mutationFn: (id: string) => rpc<Record<string, number>>(supabase.rpc('import_undo', { p_import: id })), onSuccess: refresh });
}
export interface KeptRow {
  kind: string;
  record_id: string;
  name: string | null;
  reason: 'used' | 'changed';
}
export function useKept(id: string, enabled: boolean) {
  const { business } = useWorkspace();
  return useQuery({
    enabled,
    queryKey: [...keys.imports(business.id), 'kept', id],
    queryFn: () => rpc<KeptRow[]>(supabase.rpc('import_kept', { p_import: id })),
  });
}

/** The file goes to the private store, then the request names it. */
export function useGiveToTeam() {
  const { business, branch } = useWorkspace();
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (p: { bytes: Uint8Array; type: 'csv' | 'xlsx'; about: ImportKind | 'other'; source: Source; note: string; consent: boolean }) => {
      const path = `${business.id}/${Crypto.randomUUID()}.${p.type}`;
      const { error } = await supabase.storage.from('imports').upload(path, p.bytes as Uint8Array<ArrayBuffer>, {
        contentType: p.type === 'csv' ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        upsert: false,
      });
      // The store's own rule: at most 5 files a salon.
      if (error) throw /row-level security/i.test(error.message) ? new Error('too_many_files') : error;
      await rpc(supabase.rpc('request_import', { p: asJson({ branch_id: branch.id, path, about: p.about, source: p.source, note: p.note, consent: p.consent }) }));
    },
    onSettled: () => client.invalidateQueries({ queryKey: keys.imports(business.id) }),
  });
}
export function useTakeBack() {
  const { business } = useWorkspace();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => rpc(supabase.rpc('take_back_import', { p_request: id })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.imports(business.id) }),
  });
}

/** Past visits an import brought in for one customer. */
export function useOldVisits(customerId: string, enabled: boolean) {
  const { business } = useWorkspace();
  return useQuery({
    enabled,
    queryKey: [...keys.customers(business.id), 'old-visits', customerId],
    queryFn: () =>
      rpc<Pick<Tables<'old_visits'>, 'id' | 'visited_on' | 'what' | 'staff_name' | 'amount_minor'>[]>(
        supabase.from('old_visits').select('id, visited_on, what, staff_name, amount_minor').eq('customer_id', customerId).order('visited_on', { ascending: false }).limit(100),
      ),
  });
}
