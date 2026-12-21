/**
 * Help A to Z, Part 4: "Did this help?" on an article or a chat answer (help_rate; a second tap changes the first),
 * searches that found nothing (help_miss, counted for the Console), and Ask For This Feature (help_ask_feature, owner
 * and manager). All three need a signed-in salon member.
 */
import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';

import { useSession } from '@/features/auth/session';
import type { Role } from '@/lib/permissions';
import { supabase } from '@/lib/supabase';

import type { HelpLanguage } from './model';

/** The logins that can ask for a feature (the others are told to ask their owner). */
export const canAskFeature = (role: Role | null) => role === 'owner' || role === 'manager';

export interface HelpRating {
  article: string;
  helped: boolean;
  language: HelpLanguage;
  /** The chat answer being rated, when it is one. */
  message?: string;
}

export function useHelpRate() {
  const { business } = useSession();
  return useMutation({
    mutationFn: async (v: HelpRating) => {
      if (!business) throw new Error('not_allowed');
      const { error } = await supabase.rpc('help_rate', {
        p_business: business.id,
        p_article: v.article,
        p_helped: v.helped,
        p_language: v.language,
        ...(v.message ? { p_message: v.message } : {}),
      });
      if (error) throw error;
    },
  });
}

/** Ask For This Feature: true when this salon asks for the first time, false when it had asked already. */
export function useHelpAskFeature() {
  const { business } = useSession();
  return useMutation({
    mutationFn: async (feature: string) => {
      if (!business) throw new Error('not_allowed');
      const { data, error } = await supabase.rpc('help_ask_feature', {
        p_business: business.id,
        p_feature: feature,
      });
      if (error) throw error;
      return data === true;
    },
  });
}

/** Searches already counted in this session (each question once). */
const sentMisses = new Set<string>();
const MISS_WAIT_MS = 2_000;

/**
 * Counts a search that found nothing, once the person has stopped typing for about 2 seconds: at least 3 letters,
 * each question once a session, never for someone signed out. Fire and forget.
 */
export function useHelpMiss(query: string, nothingFound: boolean, language: HelpLanguage) {
  const { business } = useSession();
  const businessId = business?.id;
  const q = query.trim();
  useEffect(() => {
    if (!businessId || !nothingFound || q.length < 3) return;
    const key = q.toLocaleLowerCase();
    if (sentMisses.has(key)) return;
    const timer = setTimeout(() => {
      if (sentMisses.has(key)) return;
      sentMisses.add(key);
      void supabase
        .rpc('help_miss', {
          p_business: businessId,
          p_question: q,
          p_language: language,
          p_source: 'search',
        })
        .then(
          () => undefined,
          () => undefined,
        );
    }, MISS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [businessId, nothingFound, q, language]);
}

/** For tests: forget the searches counted so far. */
export function resetHelpMisses() {
  sentMisses.clear();
}
