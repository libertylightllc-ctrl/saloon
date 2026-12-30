/**
 * The demo salons behind the website's app pictures (full update, Phase 4): one set in dollars for every visitor
 * (global pricing brief of 12 Dec 2026, A4.10: USD prices, a mix of names, a neutral branch such as "Downtown"), shown
 * in the app's 7 languages. Names typed by a salon (services, stock, people) are renamed per language, as a salon
 * there would type them; salon names stay as written. All of it is made up: no real customer data.
 */
export const LANGS = ['en', 'ar', 'hi', 'ur', 'es', 'fr', 'pt'] as const;
export type Lang = (typeof LANGS)[number];
export type Cur = 'usd';

/** English → [ar, hi, ur, es, fr, pt]. */
type Names = Record<string, readonly [string, string, string, string, string, string]>;

export { CATEGORIES, ITEMS, ROOMS, SERVICES } from '../../src/features/setup/starterNames';

/** People's names: Latin in es/fr/pt, written in the language's own script in ar, hi and ur. */
export const PEOPLE: Names = {
  Imran: ['عمران', 'इमरान', 'عمران', 'Imran', 'Imran', 'Imran'],
  Rafiq: ['رفيق', 'रफ़ीक़', 'رفیق', 'Rafiq', 'Rafiq', 'Rafiq'],
  Sameer: ['سمير', 'समीर', 'سمیر', 'Sameer', 'Sameer', 'Sameer'],
  'Ahmed Khan': ['أحمد خان', 'अहमद ख़ान', 'احمد خان', 'Ahmed Khan', 'Ahmed Khan', 'Ahmed Khan'],
  'Yousef Ali': ['يوسف علي', 'यूसुफ़ अली', 'یوسف علی', 'Yousef Ali', 'Yousef Ali', 'Yousef Ali'],
  'Omar Saeed': ['عمر سعيد', 'उमर सईद', 'عمر سعید', 'Omar Saeed', 'Omar Saeed', 'Omar Saeed'],
  Mariam: ['مريم', 'मरियम', 'مریم', 'Mariam', 'Mariam', 'Mariam'],
  Aisha: ['عائشة', 'आयशा', 'عائشہ', 'Aisha', 'Aisha', 'Aisha'],
  Leila: ['ليلى', 'लैला', 'لیلیٰ', 'Leila', 'Leila', 'Leila'],
  Priya: ['بريا', 'प्रिया', 'پریا', 'Priya', 'Priya', 'Priya'],
  'Fatima Al Mansoori': ['فاطمة المنصوري', 'फ़ातिमा अल मंसूरी', 'فاطمہ المنصوری', 'Fatima Al Mansoori', 'Fatima Al Mansoori', 'Fatima Al Mansoori'],
  'Sara Ahmed': ['سارة أحمد', 'सारा अहमद', 'سارہ احمد', 'Sara Ahmed', 'Sara Ahmed', 'Sara Ahmed'],
  'Noor Hassan': ['نور حسن', 'नूर हसन', 'نور حسن', 'Noor Hassan', 'Noor Hassan', 'Noor Hassan'],
  Omar: ['عمر', 'उमर', 'عمر', 'Omar', 'Omar', 'Omar'],
  Sara: ['سارة', 'सारा', 'سارہ', 'Sara', 'Sara', 'Sara'],
  Layla: ['ليلى', 'लैला', 'لیلیٰ', 'Layla', 'Layla', 'Layla'],
  Nadia: ['نادية', 'नादिया', 'نادیہ', 'Nadia', 'Nadia', 'Nadia'],
  Marcus: ['ماركوس', 'मार्कस', 'مارکس', 'Marcus', 'Marcus', 'Marcus'],
  Leo: ['ليو', 'लियो', 'لیو', 'Leo', 'Léo', 'Léo'],
  Andre: ['أندريه', 'आंद्रे', 'آندرے', 'Andrés', 'André', 'André'],
  'James Carter': ['جيمس كارتر', 'जेम्स कार्टर', 'جیمز کارٹر', 'James Carter', 'James Carter', 'James Carter'],
  'Daniel Kim': ['دانيال كيم', 'डैनियल किम', 'ڈینیئل کم', 'Daniel Kim', 'Daniel Kim', 'Daniel Kim'],
  'Ryan Brooks': ['رايان بروكس', 'रायन ब्रुक्स', 'رائن بروکس', 'Ryan Brooks', 'Ryan Brooks', 'Ryan Brooks'],
  Emma: ['إيما', 'एमा', 'ایما', 'Emma', 'Emma', 'Emma'],
  Sofia: ['صوفيا', 'सोफ़िया', 'صوفیہ', 'Sofía', 'Sofia', 'Sofia'],
  Chloe: ['كلوي', 'क्लोई', 'کلوئی', 'Chloe', 'Chloé', 'Chloe'],
  Maya: ['مايا', 'माया', 'مایا', 'Maya', 'Maya', 'Maya'],
  'Olivia Bennett': ['أوليفيا بينيت', 'ओलिविया बेनेट', 'اولیویا بینیٹ', 'Olivia Bennett', 'Olivia Bennett', 'Olivia Bennett'],
  'Grace Miller': ['غريس ميلر', 'ग्रेस मिलर', 'گریس ملر', 'Grace Miller', 'Grace Miller', 'Grace Miller'],
  'Ava Thompson': ['آفا طومسون', 'एवा थॉम्पसन', 'ایوا تھامسن', 'Ava Thompson', 'Ava Thompson', 'Ava Thompson'],
  Lucas: ['لوكاس', 'लुकास', 'لوکاس', 'Lucas', 'Lucas', 'Lucas'],
  Mia: ['ميا', 'मिया', 'میا', 'Mía', 'Mia', 'Mia'],
  Hannah: ['هانا', 'हन्ना', 'ہانا', 'Hannah', 'Hannah', 'Hannah'],
  Zoe: ['زوي', 'ज़ोई', 'زوئی', 'Zoe', 'Zoé', 'Zoe'],
  Daniel: ['دانيال', 'डैनियल', 'ڈینیئل', 'Daniel', 'Daniel', 'Daniel'],
  Raj: ['راج', 'राज', 'راج', 'Raj', 'Raj', 'Raj'],
  Maria: ['ماريا', 'मारिया', 'ماریا', 'María', 'Maria', 'Maria'],
  Elena: ['إيلينا', 'एलेना', 'ایلینا', 'Elena', 'Elena', 'Elena'],
  Yusuf: ['يوسف', 'यूसुफ़', 'یوسف', 'Yusuf', 'Yusuf', 'Yusuf'],
  Amara: ['أمارا', 'अमारा', 'امارا', 'Amara', 'Amara', 'Amara'],
  'Carlos Mendes': ['كارلوس منديز', 'कार्लोस मेंडेस', 'کارلوس مینڈیز', 'Carlos Mendes', 'Carlos Mendes', 'Carlos Mendes'],
  'Kenji Sato': ['كينجي ساتو', 'केंजी सातो', 'کینجی ساتو', 'Kenji Sato', 'Kenji Sato', 'Kenji Sato'],
  'Priya Sharma': ['بريا شارما', 'प्रिया शर्मा', 'پریا شرما', 'Priya Sharma', 'Priya Sharma', 'Priya Sharma'],
  'Hannah Weber': ['هانا ويبر', 'हन्ना वेबर', 'ہانا ویبر', 'Hannah Weber', 'Hannah Weber', 'Hannah Weber'],
  'Fatima Noor': ['فاطمة نور', 'फ़ातिमा नूर', 'فاطمہ نور', 'Fatima Noor', 'Fatima Noor', 'Fatima Noor'],
};

const ORDER: Lang[] = ['ar', 'hi', 'ur', 'es', 'fr', 'pt'];
/** `english` in `lang` (unchanged when the table has no entry). */
export function inLang(table: Names, english: string, lang: Lang): string {
  const row = table[english];
  return lang === 'en' || !row ? english : row[ORDER.indexOf(lang)]!;
}

/** A visit on a salon's queue: a walk-in waiting `wait` minutes, one in the chair for `started` minutes, or a
 *  booking `in` minutes from now. No name = the app's own "Guest". */
export interface Visit {
  name?: string;
  services: string[];
  staff?: string;
  room?: boolean;
  wait?: number;
  started?: number;
  in?: number;
}

export interface Salon {
  mode: 'gents' | 'ladies' | 'unisex' | 'wellness' | 'pets';
  business: string;
  branch: string;
  address: string;
  phone: string;
  owner: string;
  staff: string[];
  visits: Visit[];
  /** Service prices in the salon's currency (minor units); others keep the starter price. */
  prices?: Record<string, number>;
}

export interface CurrencySet {
  country: { country_code: string; currency: string; tax_name: string; tax_rate_bps: number; tax_inclusive?: boolean; tax_id_label?: string };
  salons: Record<'gents' | 'ladies' | 'unisex' | 'wellness', Salon>;
  /** The ladies salon's day (minor units): money in the drawer at the start, today's two sales, yesterday's, a cost
   *  paid from the till, a staff advance and a tip. */
  day: { opening: number; sales: [string, 'cash' | 'card'][]; yesterday: number; expense: number; advance: number; tip: number };
  /** The barber shop's month for the report: sales, and costs by category. */
  month: { sales: number; prices: number[]; costs: [string, number][] };
}

export const SETS: Record<Cur, CurrencySet> = {
  usd: {
    country: { country_code: 'US', currency: 'USD', tax_name: 'Sales tax', tax_rate_bps: 0, tax_inclusive: false, tax_id_label: 'Tax ID' },
    salons: {
      gents: {
        mode: 'gents', business: 'Northside Barbers', branch: 'Main Street', address: '214 Main Street', phone: '+1 212 555 0142', owner: 'Daniel',
        staff: ['Daniel', 'Raj', 'Leo'],
        prices: { Haircut: 3_200, Shave: 3_000, 'Beard Trim': 1_800, 'Beard Color': 2_500, 'Hair Color': 5_500, Facial: 4_000, 'Head Massage': 2_500 },
        visits: [
          { name: 'Carlos Mendes', services: ['Haircut', 'Beard Trim'], staff: 'Raj', wait: 4 },
          { services: ['Shave'], wait: 2 },
          { name: 'Kenji Sato', services: ['Haircut'], staff: 'Leo', started: 12 },
          { name: 'Ahmed Khan', services: ['Haircut', 'Head Massage'], staff: 'Daniel', in: 40 },
        ],
      },
      ladies: {
        mode: 'ladies', business: 'Willow Hair and Spa', branch: 'Downtown', address: '58 Willow Avenue', phone: '+1 212 555 0177', owner: 'Maria',
        staff: ['Sofia', 'Aisha', 'Elena'],
        prices: {
          'Hair Styling': 7_500, 'Blow-dry': 5_000, 'Hair Color': 14_000, Manicure: 3_500, Pedicure: 5_000, 'Gel Nails': 5_500, 'Facial & Eye': 9_000,
          Threading: 1_800, Waxing: 4_000, 'Bridal Makeup': 35_000, 'Moroccan Bath': 12_000, 'Swedish Massage': 11_000,
        },
        visits: [
          { services: ['Threading'], wait: 3 },
          { name: 'Priya Sharma', services: ['Swedish Massage'], staff: 'Aisha', room: true, started: 18 },
          { name: 'Hannah Weber', services: ['Blow-dry'], staff: 'Sofia', in: 35 },
          { name: 'Fatima Noor', services: ['Gel Nails'], staff: 'Elena', in: 80 },
        ],
      },
      unisex: {
        mode: 'unisex', business: 'Studio Nine', branch: 'Studio Nine', address: '9 Harbor Lane', phone: '+1 212 555 0119', owner: 'Lucas',
        staff: [],
        prices: { "Men's Haircut": 3_500, "Women's Haircut": 6_500, 'Blow-dry': 4_500, 'Hair Color': 9_500, 'Beard Trim': 2_000, Manicure: 3_000, Facial: 7_500 },
        visits: [
          { name: 'Yusuf', services: ["Men's Haircut"], wait: 6 },
          { name: 'Mia', services: ['Blow-dry'], wait: 3 },
          { services: ['Beard Trim'], wait: 1 },
        ],
      },
      wellness: {
        mode: 'wellness', business: 'Juniper Wellness Studio', branch: 'Juniper', address: '120 Juniper Road', phone: '+1 212 555 0163', owner: 'Hannah',
        staff: [],
        prices: {
          Manicure: 3_500, Pedicure: 5_000, 'Gel Nails': 5_500, 'Lash Lift': 8_500, 'Brow Shaping & Tint': 4_500, 'Classic Facial': 9_500,
          'Swedish Massage': 11_000, 'Deep Tissue Massage': 13_000, Waxing: 4_000,
        },
        visits: [
          { name: 'Amara', services: ['Manicure'], wait: 5 },
          { name: 'Zoe', services: ['Lash Lift'], wait: 2 },
          { services: ['Pedicure'], wait: 1 },
        ],
      },
    },
    day: { opening: 40_000, sales: [['Blow-dry', 'cash'], ['Gel Nails', 'card']], yesterday: 9_000, expense: 1_200, advance: 10_000, tip: 1_000 },
    month: {
      sales: 2_148_000,
      prices: [1_800, 2_500, 3_000, 3_200, 4_000, 5_000, 5_500, 6_500],
      costs: [
        ['rent', 450_000], ['electricity', 62_000], ['marketing', 85_000], ['licences', 30_000], ['cleaning', 40_000],
        ['repairs', 35_000], ['internet_phone', 18_000], ['uniforms', 15_000], ['water', 12_000], ['tea_food', 20_000],
      ],
    },
  },
};

/**
 * A time zone where it is mid-afternoon now, so the pictures show a salon at work (the zone is not shown anywhere;
 * the country, currency and words stay the set's own). Re-run early in a month and the report has few days.
 */
export function afternoonZone(now = new Date()): string {
  const zones = [
    'Pacific/Kiritimati', 'Pacific/Auckland', 'Pacific/Fiji', 'Australia/Sydney', 'Asia/Tokyo', 'Asia/Shanghai', 'Asia/Bangkok',
    'Asia/Dhaka', 'Asia/Karachi', 'Asia/Dubai', 'Europe/Moscow', 'Europe/Athens', 'Europe/Paris', 'Europe/London', 'Atlantic/Azores',
    'America/Noronha', 'America/Sao_Paulo', 'America/Halifax', 'America/New_York', 'America/Chicago', 'America/Denver',
    'America/Los_Angeles', 'America/Anchorage', 'Pacific/Honolulu',
  ];
  const hour = (zone: string) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(now));
  return zones.reduce((best, z) => (Math.abs(hour(z) - 16) < Math.abs(hour(best) - 16) ? z : best));
}

/** Today in `zone` (yyyy-mm-dd), `days` from now. */
export function dateIn(zone: string, days = 0): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone }).format(new Date(Date.now() + days * 86_400_000));
}
