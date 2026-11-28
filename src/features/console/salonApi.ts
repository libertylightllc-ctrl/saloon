/**
 * Console → Salons, Part C of the owner's brief: actions on a salon's card. Each one is checked on the server
 * (platform owners only) and written to Changes there.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';

import { supabase } from '@/lib/supabase';

/** C4: answer a waiting plan request with a pilot or more free time, or decline it with a message to the owner. */
export type RequestAnswer =
  | { business: string; answer: 'offer'; access: { action: 'pilot'; days: number } | { action: 'extend' }; message: string }
  | { business: string; answer: 'decline'; message: string };

export function useAnswerRequest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (v: RequestAnswer) => {
      const { error } = await supabase.rpc('admin_answer_request', {
        p_business: v.business,
        p_answer: v.answer,
        p_message: v.message.trim(),
        ...(v.answer === 'offer' ? { p_access: v.access } : {}),
      });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}

/**
 * C5: reopen a closed salon, with a reason. The owner's login comes back on (they switch their staff on); paid time
 * the closing cut short is not given back. Refused when the owner deleted their account.
 */
export function useReopenSalon() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ business, reason }: { business: string; reason: string }) => {
      const { error } = await supabase.rpc('admin_reopen_salon', { p_business: business, p_reason: reason.trim() });
      if (error) throw error;
    },
    onSuccess: () => void client.invalidateQueries({ queryKey: ['platform'] }),
  });
}
