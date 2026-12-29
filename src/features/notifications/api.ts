/** My notifications (the database gives only mine), the unread numbers, mark read, and refund requests. */
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { keys } from '@/features/live/useLiveSync';
import { asJson, supabase } from '@/lib/supabase';

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  entity_type: string | null;
  entity_id: string | null;
  read_at: string | null;
  created_at: string;
  /** What became of the booking since: moved, cancelled, or its status now. Null when this login may not see it. */
  state?: string | null;
}

/** The bell's tabs: about bookings, the rest, or everything. */
export type AlertKind = 'bookings' | 'other' | 'all';
export const ALERT_STEP = 50;

export interface RefundRequest {
  id: string;
  amount_minor: number;
  reason: string;
  status: 'open' | 'done' | 'dismissed';
  created_at: string;
  members: { display_name: string } | null;
}

/** One tab of the bell, 50 at a time: "Show More" asks for those before the last one shown (my_alerts). */
export function useNotifications(memberId: string, kind: AlertKind, ready = true) {
  return useInfiniteQuery({
    enabled: ready,
    queryKey: [...keys.notifications(memberId), 'list', kind],
    initialPageParam: null as { at: string; id: string } | null,
    queryFn: async ({ pageParam }): Promise<AppNotification[]> => {
      const { data, error } = await supabase.rpc('my_alerts', {
        p_member: memberId,
        p_kind: kind,
        ...(pageParam ? { p_before: pageParam.at, p_before_id: pageParam.id } : {}),
      });
      if (error) throw error;
      return data.map(({ service, ...n }) => ({ ...n, data: { ...(n.data as Record<string, unknown>), ...(service ? { service } : {}) } }));
    },
    getNextPageParam: (page) => {
      const last = page[page.length - 1];
      return last && page.length === ALERT_STEP ? { at: last.created_at, id: last.id } : undefined;
    },
  });
}

/** The unread ones, as the tabs show them; the bell shows both together. */
export function useUnread(memberId: string) {
  return useQuery({
    queryKey: [...keys.notifications(memberId), 'unread'],
    queryFn: async (): Promise<{ bookings: number; other: number }> => {
      const { data, error } = await supabase.rpc('my_unread_alerts', { p_member: memberId });
      if (error) throw error;
      return data as { bookings: number; other: number };
    },
  });
}

export function useMarkRead(memberId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[] | null) => {
      const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids ?? undefined });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: keys.notifications(memberId) }),
  });
}

export function useRefundRequest(saleId: string) {
  return useQuery({
    queryKey: ['refund-request', saleId],
    queryFn: async (): Promise<RefundRequest | null> => {
      const { data, error } = await supabase
        .from('refund_requests')
        .select('id, amount_minor, reason, status, created_at, members!refund_requests_requested_by_fkey(display_name)')
        .eq('sale_id', saleId)
        .eq('status', 'open')
        .maybeSingle();
      if (error) throw error;
      return data as unknown as RefundRequest | null;
    },
  });
}

export function useRequestRefund(saleId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { amount_minor: number; reason: string }) => {
      const { error } = await supabase.rpc('request_refund', { p: asJson({ ...input, sale_id: saleId }) });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['refund-request', saleId] }),
  });
}

export function useDismissRequest(saleId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; note: string | null }) => {
      const { error } = await supabase.rpc('dismiss_refund_request', { p_id: input.id, p_note: input.note ?? '' });
      if (error) throw error;
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['refund-request', saleId] }),
  });
}
