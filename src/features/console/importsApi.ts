/** Files salons gave the Saloqo team to import (Release 5). Opening one is recorded, and the salon's owner sees it. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { Source } from '@/features/import/api';
import type { ImportKind } from '@/features/import/columns';
import { useIsPlatformAdmin } from '@/features/plan/api';
import { supabase } from '@/lib/supabase';

export interface TeamRequest {
  id: string;
  business_id: string;
  branch_id: string;
  salon: string;
  code: string;
  about: ImportKind | 'other';
  source: Source;
  note: string | null;
  status: 'waiting' | 'working' | 'done' | 'returned' | 'taken_back' | 'expired';
  created_at: string;
  delete_after: string;
  closed_at: string | null;
  opened: number;
  imports: { id: string; kind: ImportKind; status: 'running' | 'done' | 'undone'; counts: Record<string, number> }[];
}

const KEY = ['platform', 'imports'] as const;

export function useTeamRequests() {
  const admin = useIsPlatformAdmin();
  return useQuery({
    enabled: admin.data === true,
    queryKey: KEY,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('admin_import_requests');
      if (error) throw error;
      return (data ?? []) as unknown as TeamRequest[];
    },
    staleTime: 60_000,
  });
}
/** How many wait for the team: the tab's red count, and More's row. */
export const useWaitingImports = () => (useTeamRequests().data ?? []).filter((r) => r.closed_at === null).length;

/** Records the opening first; only then can the file be read, for 15 minutes. */
export function useOpenFile() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<Uint8Array> => {
      const { data: path, error } = await supabase.rpc('admin_open_import', { p_request: id });
      if (error) throw error;
      const file = await supabase.storage.from('imports').download(path);
      if (file.error) throw file.error;
      return new Uint8Array(await file.data.arrayBuffer());
    },
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}

export function useCloseRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (p: { id: string; done: boolean; answer: string }) => {
      const { error } = await supabase.rpc('admin_close_import', { p_request: p.id, p_done: p.done, p_answer: p.answer.trim() || undefined });
      if (error) throw error;
    },
    onSettled: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
