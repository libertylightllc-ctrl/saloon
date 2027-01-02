// The push sender's own small i18next (Batch 2, item 7): the app's words for an alert in the person's language, with
// the app's rules: "{{name}}" filled in, plural forms when there is a count, English when a language lacks a key, and
// in Arabic and Urdu each filled-in value kept in its own direction (src/lib/i18n.ts, isolateForRtl). Amounts as the
// app writes them (src/lib/money.ts) and dates with the language's names and Latin digits (src/lib/dates.ts).
// No imports (the words and decimals come in from ./pushWords.ts), so the app's tests check it against the app
// (src/features/notifications/pushWords.test.ts).

type Words = (key: string, values?: Record<string, unknown>) => string;
type Money = { amount: (minor: number) => string; bps: (bps: number) => string };
type Formats = { at: (iso: string) => string; day: (date: string, pattern: string) => string; time: (iso: string, zone: string) => string };

export const LANGUAGES = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'];
const RTL = new Set(['ar', 'ur']);

export function translator(
  language: string,
  PUSH_WORDS: Record<string, Record<string, string>>,
): Words {
  const lang = LANGUAGES.includes(language) ? language : 'en';
  const plural = new Intl.PluralRules(lang);
  const find = (key: string, count: unknown): string | undefined => {
    for (const words of [PUSH_WORDS[lang]!, PUSH_WORDS.en!]) {
      if (typeof count === 'number') {
        const form = words[`${key}_${plural.select(count)}`];
        if (form !== undefined) return form;
      }
      if (words[key] !== undefined) return words[key];
    }
    return undefined;
  };
  return (key, values = {}) => {
    const text =
      find(key, values.count) ??
      (typeof values.defaultValue === 'string' ? values.defaultValue : key);
    return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, name: string) => {
      const value = values[name];
      if (value === undefined || value === null || typeof value === 'object') return all;
      return RTL.has(lang) ? `⁨${String(value)}⁩` : String(value);
    });
  };
}

const group = (whole: string) => whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** "AED 1,240.00", "-AED 5.00", "KWD 2.100": as src/lib/money.ts formatMoney. */
export function money(currency: string, decimalsOf: Record<string, number>): Money {
  const decimals = decimalsOf[currency] ?? 2;
  return {
    amount: (minor) => {
      const digits = String(Math.abs(Math.trunc(minor))).padStart(decimals + 1, '0');
      const whole = group(digits.slice(0, digits.length - decimals));
      const body = decimals > 0 ? `${whole}.${digits.slice(digits.length - decimals)}` : whole;
      return `${minor < 0 ? '-' : ''}${currency} ${body}`;
    },
    bps: (bps) => {
      const tenths = Math.round(Math.abs(bps) * 10);
      const whole = Math.trunc(tenths / 1000);
      const fraction = String(tenths % 1000)
        .padStart(3, '0')
        .replace(/0+$/, '');
      return `${bps < 0 ? '-' : ''}${fraction ? `${whole}.${fraction}` : whole}%`;
    },
  };
}

const LOCALE: Record<string, string> = { en: 'en-GB', pt: 'pt-BR' };

// Times as the app writes them (owner, 16 Dec 2026): 12-hour in English, Arabic, Urdu and Hindi ("2:30 PM", Arabic
// "2:30 م", Urdu and Hindi in Latin letters), 24-hour in Spanish, French and Portuguese ("14:30"). The app follows each
// phone's own 12/24-hour setting, which the sender cannot see, so it uses the clock phones in each language usually
// show. In Urdu the time is kept left to right ("2:30 PM", never "PM 2:30"), as in src/lib/dates.ts.
const DAY_PERIOD: Record<string, [string, string]> = { en: ['AM', 'PM'], ar: ['ص', 'م'], ur: ['AM', 'PM'], hi: ['AM', 'PM'] };

function clock(date: Date, zone: string, language: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24;
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  const period = DAY_PERIOD[language];
  if (!period) return `${String(hour).padStart(2, '0')}:${minute}`;
  const text = `${hour % 12 || 12}:${minute} ${period[hour < 12 ? 0 : 1]}`;
  return language === 'ur' ? `\u2066${text}\u2069` : text;
}

/** Dates in the person's language and the salon's time zone, digits Latin: "Tue 15 Dec · 2:30 PM". */
export function formats(language: string, timeZone: string): Formats {
  const locale = `${LOCALE[language] ?? language}-u-nu-latn`;
  const part = (date: Date, zone: string, options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, timeZone: zone }).format(date);
  const dayOf = (date: Date, zone: string, pattern: string) => {
    const weekday = () => part(date, zone, { weekday: 'short' });
    const d = () => part(date, zone, { day: 'numeric' });
    const month = (style: 'short' | 'long') => part(date, zone, { month: style });
    const year = () => part(date, zone, { year: 'numeric' });
    switch (pattern) {
      case 'MMMM yyyy':
        return `${month('long')} ${year()}`;
      case 'd MMM yyyy':
        return `${d()} ${month('short')} ${year()}`;
      default:
        return `${weekday()} ${d()} ${month('short')}`;
    }
  };
  return {
    at: (iso) => {
      const date = new Date(iso);
      const zone = safeZone(timeZone);
      return `${dayOf(date, zone, 'EEE d MMM')} · ${clock(date, zone, LANGUAGES.includes(language) ? language : 'en')}`;
    },
    time: (iso, zone) => clock(new Date(iso), safeZone(zone), LANGUAGES.includes(language) ? language : 'en'),
    day: (date, pattern) => dayOf(new Date(`${date}T12:00:00Z`), 'UTC', pattern),
  };
}

function safeZone(zone: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return zone;
  } catch {
    return 'UTC';
  }
}
