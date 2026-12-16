/**
 * The branch's Google review link and switch (Release 2 Part B): owner, saved at once, kept by the database only when
 * it is one of Google's links (set_branch_google_review, migration 162).
 */
import { useMutation } from '@tanstack/react-query';

import { useSession } from '@/features/auth/session';
import { supabase } from '@/lib/supabase';

export interface GoogleReviewSetting {
  url: string | null;
  on: boolean;
}

/** The branch's setting, from its row. */
export function googleReviewOf(branch: { google_review_url?: string | null; google_review_on?: boolean | null }): GoogleReviewSetting {
  const url = branch.google_review_url ?? null;
  return { url, on: Boolean(url) && branch.google_review_on === true };
}

/** Saves the link (blank takes it off) and the switch; the first link saved turns the line on. */
export function useSetGoogleReview(branchId: string) {
  const { reload } = useSession();
  return useMutation({
    mutationFn: async (next: { url: string; on: boolean }) => {
      const { data, error } = await supabase.rpc('set_branch_google_review', { p_branch: branchId, p_url: next.url, p_on: next.on });
      if (error) throw error;
      return data as unknown as GoogleReviewSetting;
    },
    onSuccess: () => reload(),
  });
}
