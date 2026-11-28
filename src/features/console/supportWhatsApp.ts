/**
 * Reply on WhatsApp (pending work of 28 Nov, 1.1): the message WhatsApp opens with, in the language the person uses the
 * app in (whatever language the console is in): a greeting with their name, who is writing and about which salon, then
 * the answer typed in the console, if any.
 */
import type { TFunction } from 'i18next';

import { brand } from '@/config/brand';
import { DEFAULT_LANGUAGE, i18n, isLanguage, loadLanguage } from '@/lib/i18n';

export interface SupportWhatsAppTo {
  name: string | null;
  salon: string | null;
  language: string;
}

export function supportWhatsAppText(to: SupportWhatsAppTo, answer: string, t: TFunction): string {
  const hello = to.name ? t('console.comingUp.message.hello', { name: to.name }) : t('console.comingUp.message.helloNoName');
  const intro = to.salon
    ? t('console.support.whatsappIntro.salon', { app: brand.appName, salon: to.salon })
    : t('console.support.whatsappIntro.plain', { app: brand.appName });
  return [hello, intro, answer.trim()].filter(Boolean).join('\n\n');
}

/** Loads their language first: the website has only the console's language until then. */
export async function supportWhatsAppMessage(to: SupportWhatsAppTo, answer: string): Promise<string> {
  const language = isLanguage(to.language) ? to.language : DEFAULT_LANGUAGE;
  await loadLanguage(language);
  return supportWhatsAppText(to, answer, i18n.getFixedT(language));
}
