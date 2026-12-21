/** The test questions of every language: Layer 1 (no AI) must answer each one (Help A to Z, Part 3). */
import type { HelpLanguage, HelpQuestion } from '../model';
import { EN_QUESTIONS } from './en';
import { AR_QUESTIONS } from './ar';
import { HI_QUESTIONS } from './hi';
import { UR_QUESTIONS } from './ur';
import { ES_QUESTIONS } from './es';
import { FR_QUESTIONS } from './fr';
import { PT_QUESTIONS } from './pt';

export const HELP_QUESTIONS: Readonly<Record<HelpLanguage, readonly HelpQuestion[]>> = {
  en: EN_QUESTIONS,
  ar: AR_QUESTIONS,
  hi: HI_QUESTIONS,
  ur: UR_QUESTIONS,
  es: ES_QUESTIONS,
  fr: FR_QUESTIONS,
  pt: PT_QUESTIONS,
};
