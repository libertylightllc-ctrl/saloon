// The push sender's own small i18next (Batch 2, item 7): the app's words for an alert in the person's language, with
// the app's rules: "{{name}}" filled in, plural forms when there is a count, English when a language lacks a key, and
// in Arabic and Urdu each filled-in value kept in its own direction (src/lib/i18n.ts, isolateForRtl). Amounts as the
// app writes them (src/lib/money.ts) and dates with the language's names and Latin digits (src/lib/dates.ts).
// No imports (the words and decimals come in from ./pushWords.ts), so the app's tests check it against the app
// (src/features/notifications/pushWords.test.ts).

type Words = (key: string, values?: Record<string, unknown>) => string;
type Money = { amount: (minor: number) => string; bps: (bps: number) => string };
type Formats = { at: (iso: string) => string; day: (date: string, pattern: string) => string };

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

/** Dates in the person's language and the salon's time zone, digits Latin: "Tue 15 Dec · 14:30". */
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
      return `${dayOf(date, zone, 'EEE d MMM')} · ${part(date, zone, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
    },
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
