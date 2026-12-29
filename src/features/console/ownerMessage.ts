/**
 * "Message owner": the note to a salon owner, in the language they use the app in (whatever language the console is
 * in), with the salon's name filled in. B6 (owner's brief, Part B): their free period or pilot ends soon, with its end
 * date. C3 (Part C): from any salon's card, a note from the team about the salon. WhatsApp only when the owner agreed
 * to it (the server gives the number only then), otherwise email.
 */
import type { TFunction } from 'i18next';

import { brand } from '@/config/brand';
import { formatBusinessDate } from '@/lib/dates';
import { DEFAULT_LANGUAGE, i18n, isLanguage, LANGUAGES, loadLanguage, type Language } from '@/lib/i18n';

import { plainName } from '../../../supabase/functions/_shared/plainName';

import type { EndingSalon } from './overviewApi';

/** Who the note goes to and what it is about: an ending free period or pilot, or nothing in particular (C3). */
export interface ContactTarget {
  business_id: string;
  name: string;
  owner_name: string | null;
  email: string | null;
  /** Only when the owner agreed to WhatsApp. */
  whatsapp: string | null;
  language: string;
  ending?: { status: 'free' | 'pilot'; ends_on: string };
}

export const endingTarget = (s: EndingSalon): ContactTarget => ({ ...s, ending: { status: s.status, ends_on: s.ends_on } });

export interface OwnerMessage {
  language: Language;
  subject: string;
  text: string;
}

export function ownerMessageText(s: ContactTarget, t: TFunction, language: Language): OwnerMessage {
  const vars = {
    // Typed by a stranger: an address in it must not become a link in our email.
    salon: plainName(s.name),
    app: brand.appName,
    date: s.ending ? formatBusinessDate(s.ending.ends_on, 'd MMMM yyyy', language) : '',
    path: `${t('more.title')} → ${t('more.rows.plan')}`,
  };
  const about = s.ending?.status ?? 'general';
  const owner = plainName(s.owner_name);
  const hello = owner ? t('console.comingUp.message.hello', { name: owner }) : t('console.comingUp.message.helloNoName');
  return {
    language,
    subject: t(`console.comingUp.message.subject.${about}`, vars),
    text: [
      hello,
      t(`console.comingUp.message.${about}`, vars),
      t('console.comingUp.message.reply'),
      t('console.comingUp.message.signOff', { app: brand.appName }),
    ].join('\n\n'),
  };
}

/** Loads the owner's language first: the website has only the console's language until then. */
export async function ownerMessage(s: ContactTarget): Promise<OwnerMessage> {
  const language = isLanguage(s.language) ? s.language : DEFAULT_LANGUAGE;
  await loadLanguage(language);
  return ownerMessageText(s, i18n.getFixedT(language), language);
}

/** A language by its own name ("العربية"), so it reads the same in any console language. */
export const languageName = (code: string) => LANGUAGES.find((l) => l.code === code)?.nativeName ?? code;

export const whatsappUrl = (phone: string, text: string) => `https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
