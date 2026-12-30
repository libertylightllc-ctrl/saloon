import { usePathname } from 'expo-router';
import { useEffect } from 'react';

import { withoutLink } from '@/lib/privatePages';

/** The screen someone was on before opening Help & support: sent with their message, to help fix what went wrong. */
let last: string | null = null;

export const lastScreen = () => last;

export function useTrackLastScreen() {
  const pathname = usePathname();
  useEffect(() => {
    // More and Your Account are only the way to Help.
    if (!/^\/(more|account|support|contact)$/.test(pathname)) last = withoutLink(pathname);
  }, [pathname]);
}

/** The branch open now (Help A to Z, Part 5): sent with a signed-in person's message, so the chat checks that branch. */
let branch: string | null = null;

export const chatBranch = () => branch;

/** Called inside the session: follows the branch the person has open (none when signed out). */
export function useTrackChatBranch(branchId: string | null | undefined) {
  useEffect(() => {
    branch = branchId ?? null;
  }, [branchId]);
}
