// The email for a new pilot application (owner's fix list A2): "New pilot application: <salon> (<emirate>)", every field
// of the website's form in words, when it came in (Dubai time) and a link straight to Console → Pilot (also the HTML
// email's button). The app's tests check it too (pilot.test.ts).
import { consoleSite } from './consoleSite.ts';
import { plainName } from '../_shared/plainName.ts';

export interface PilotAlert {
  id: string;
  name: string;
  salon_name: string;
  emirate: string;
  area: string | null;
  salon_type: string;
  staff_count: number;
  whatsapp: string;
  language: string;
  whatsapp_ok: boolean;
  created_at: string;
  admin_emails: string[] | null;
}


/** The form's values in words (the same as the console's English). */
const EMIRATES: Record<string, string> = {
  abu_dhabi: 'Abu Dhabi',
  dubai: 'Dubai',
  sharjah: 'Sharjah',
  ajman: 'Ajman',
  umm_al_quwain: 'Umm Al Quwain',
  ras_al_khaimah: 'Ras Al Khaimah',
  fujairah: 'Fujairah',
};
const TYPES: Record<string, string> = {
  barber: "Men's Salon & Barbershop",
  ladies: "Women's Beauty Parlour",
  unisex: 'Unisex Salon',
  spa: 'Beauty & Wellness Studio',
  beauty: 'Beauty & Wellness Studio',
  pets: 'Pet Grooming Salon',
};
const LANGUAGES: Record<string, string> = {
  en: 'English',
  ar: 'Arabic',
  hi: 'Hindi',
  ur: 'Urdu',
  es: 'Spanish',
  fr: 'French',
  pt: 'Portuguese',
};

/** "31 Oct 2026, 14:05" in Dubai. */
const received = (at: string) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dubai',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(at));

export function pilotMessage(a: PilotAlert): {
  subject: string;
  text: string;
  button: { label: string; url: string };
} {
  const emirate = EMIRATES[a.emirate] ?? a.emirate;
  const pilotTab = `${consoleSite()}/admin?tab=pilot`;
  return {
    subject: `New pilot application: ${plainName(a.salon_name)} (${emirate})`,
    text: [
      'A salon applied for the Saloqo pilot.',
      '',
      `Salon: ${plainName(a.salon_name)}`,
      `Owner: ${plainName(a.name)}`,
      `Emirate: ${emirate}`,
      `Area: ${plainName(a.area) || 'not given'}`,
      `Type: ${TYPES[a.salon_type] ?? a.salon_type}`,
      `Staff: ${a.staff_count}`,
      `WhatsApp: ${a.whatsapp} (chat: https://wa.me/${a.whatsapp.replace(/\D/g, '')})`,
      `OK to message on WhatsApp: ${a.whatsapp_ok ? 'yes' : 'no'}`,
      `Language: ${LANGUAGES[a.language] ?? a.language}`,
      `Received: ${received(a.created_at)} (Dubai time)`,
      '',
      `Approve or decline it: ${pilotTab}`,
    ].join('\n'),
    button: { label: 'Approve or decline', url: pilotTab },
  };
}
