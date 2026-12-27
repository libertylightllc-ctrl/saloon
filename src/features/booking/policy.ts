/** The salon's cancellation policy on its booking page (Release 7 C-1): which words to show, and the tick that goes with a booking. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

export interface PolicyWords {
  id: string;
  language: string;
  words: string;
}

/** The words in the page's language; without them English, else the first the salon wrote. None: the policy is off. */
export function policyFor(all: readonly PolicyWords[] | null | undefined, language: string): PolicyWords | null {
  if (!all?.length) return null;
  return all.find((p) => p.language === language) ?? all.find((p) => p.language === 'en') ?? all[0]!;
}

export interface PolicyPart {
  policy: PolicyWords | null;
  ticked: boolean;
  setTicked: (on: boolean) => void;
  /** Nothing to agree to, or agreed. */
  ready: boolean;
  /** What goes with the booking: the version ticked. */
  input: { policy?: string };
}

/** A tick is for the words on the screen: other words (another language, a change by the salon) ask again. */
export function usePolicy(all: readonly PolicyWords[] | null | undefined): PolicyPart {
  const { i18n } = useTranslation();
  const policy = policyFor(all, i18n.language);
  const [agreed, setAgreed] = useState<string | null>(null);
  const ticked = policy !== null && agreed === policy.id;
  return {
    policy,
    ticked,
    setTicked: (on) => setAgreed(on && policy ? policy.id : null),
    ready: policy === null || ticked,
    input: ticked ? { policy: policy.id } : {},
  };
}
