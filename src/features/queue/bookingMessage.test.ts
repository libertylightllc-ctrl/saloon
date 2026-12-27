import { createInstance, type TFunction } from 'i18next';

import ar from '@/locales/ar.json';
import en from '@/locales/en.json';
import fr from '@/locales/fr.json';
import ur from '@/locales/ur.json';
import { setTwelveHourClock } from '@/lib/clock';
import { isolateForRtl, type Language } from '@/lib/i18n';

import { autoKind, bookingMessageText, inSentence, messageLanguage, whatsAppUrl, type BookingMessageContext } from './bookingMessage';

const FSI = '⁨';
const PDI = '⁩';
const SITE = 'https://www.saloqo.com';
const MAP = 'https://www.google.com/maps/search/?api=1&query=Al%20Barsha%20Gents%2C%20214%20Main%20Street';

const ctx: BookingMessageContext = {
  id: 'a1',
  status: 'booked',
  scheduled_at: '2026-12-15T12:00:00Z',
  duration_min: 30,
  token: 'AbCdEfGhIjKlMnOpQrStUvWx',
  customer_name: 'Kenji Sato',
  phone: '+971 50 111 2233',
  phone_hidden: false,
  language: null,
  staff_name: 'Leo',
  services: ['Haircut', 'Beard Trim'],
  business_name: 'Al Barsha Gents',
  branch_name: 'Al Barsha Gents',
  address: '214 Main Street',
  timezone: 'Asia/Dubai',
  country_code: 'AE',
  receipt_language: 'en',
  reminder_note: 'Free parking behind the building.',
  last_sent: null,
};

// As the app's i18n does (src/lib/i18n.ts): every value between direction marks in Arabic and Urdu.
async function tOf(lng: Language): Promise<TFunction> {
  const i18n = createInstance();
  await i18n
    .use({ type: 'formatter', init: () => {}, format: (v: unknown, _f: unknown, l: string) => isolateForRtl(v, l), add: () => {}, addCached: () => {} } as never)
    .init({
      lng,
      fallbackLng: false,
      resources: { [lng]: { translation: { en, ar, ur, fr }[lng as 'en'] } },
      interpolation: { escapeValue: false, alwaysFormat: true },
    });
  return i18n.t;
}

beforeAll(() => setTwelveHourClock(false));

describe('booking message (Release 1)', () => {
  it('in English: the time in the salon, services, staff, address, map and the private link', async () => {
    const text = bookingMessageText(ctx, 'confirmed', await tOf('en'), 'en', SITE);
    expect(text).toBe(
      [
        'Hello Kenji Sato,',
        'Your booking at Al Barsha Gents is confirmed.',
        'When: Tuesday 15 December · 16:00\nServices: Haircut, Beard Trim\nWith: Leo\nAddress: 214 Main Street',
        `Map:\n${MAP}`,
        `To change or cancel:\n${SITE}/booking/AbCdEfGhIjKlMnOpQrStUvWx`,
        'Free parking behind the building.',
        'See you soon!',
      ].join('\n\n'),
    );
  });

  it.each(['ar', 'ur'] as const)('in %s: each link alone on its line, never between direction marks', async (lng) => {
    const text = bookingMessageText({ ...ctx, language: lng }, 'reminder', await tOf(lng), lng, SITE);
    const lines = text.split('\n');
    const map = lines.indexOf(MAP);
    const link = lines.indexOf(`${SITE}/booking/AbCdEfGhIjKlMnOpQrStUvWx`);
    expect(map).toBeGreaterThan(0);
    expect(link).toBeGreaterThan(0);
    // The label is the line before, ending in a colon; the link line is the link and nothing else.
    expect(lines[map - 1]).toMatch(/:$/);
    expect(lines[link - 1]).toMatch(/:$/);
    for (const l of [lines[map]!, lines[link]!]) expect(l).not.toMatch(/[⁦-⁩‎‏]/);
    // The salon's own text is isolated so it reads the right way round.
    expect(text).toContain(`${FSI}214 Main Street${PDI}`);
    expect(text).toContain(`${FSI}Free parking behind the building.${PDI}`);
    expect(text).toContain(`${FSI}Al Barsha Gents${PDI}`);
    expect(text).toContain(`${FSI}Leo${PDI}`);
  });

  it('in French: a non-breaking space before each colon, the links still alone', async () => {
    const text = bookingMessageText(ctx, 'changed', await tOf('fr'), 'fr', SITE);
    expect(text).toContain('Quand : ');
    expect(text.split('\n')).toContain(MAP);
    expect(text).not.toMatch(/ :/);
  });

  it('the salon time zone decides the time shown', async () => {
    const t = await tOf('en');
    expect(bookingMessageText(ctx, 'reminder', t, 'en', SITE)).toContain('When: Tuesday 15 December · 16:00');
    expect(bookingMessageText({ ...ctx, timezone: 'America/New_York' }, 'reminder', t, 'en', SITE)).toContain(
      'When: Tuesday 15 December · 07:00',
    );
    expect(bookingMessageText({ ...ctx, scheduled_at: '2026-12-15T21:30:00Z' }, 'reminder', t, 'en', SITE)).toContain(
      'When: Wednesday 16 December · 01:30',
    );
  });

  it('leaves out what it does not have', async () => {
    const text = bookingMessageText(
      { ...ctx, token: null, staff_name: null, address: null, reminder_note: '  ', customer_name: null },
      'confirmed',
      await tOf('en'),
      'en',
      SITE,
    );
    expect(text).not.toMatch(/With:|Address:|To change or cancel|Hello/);
    expect(text).toContain('Map:\nhttps://www.google.com/maps/search/?api=1&query=Al%20Barsha%20Gents');
  });

  it('a branch with its own name shows both', async () => {
    const text = bookingMessageText({ ...ctx, branch_name: 'Marina' }, 'confirmed', await tOf('en'), 'en', SITE);
    expect(text).toContain('Your booking at Al Barsha Gents · Marina is confirmed.');
  });

  it("the customer's language when known, otherwise the receipt language", () => {
    expect(messageLanguage({ language: 'ar', receipt_language: 'en' })).toBe('ar');
    expect(messageLanguage({ language: null, receipt_language: 'ur' })).toBe('ur');
    expect(messageLanguage({ language: 'xx', receipt_language: null })).toBe('en');
  });

  it("in a booking's details: the confirmation first, a reminder when it is near or already confirmed", () => {
    const now = new Date('2026-12-10T12:00:00Z');
    expect(autoKind({ scheduled_at: '2026-12-15T12:00:00Z', last_sent: null }, now)).toBe('confirmed');
    expect(autoKind({ scheduled_at: '2026-12-11T12:00:00Z', last_sent: null }, now)).toBe('reminder');
    expect(
      autoKind({ scheduled_at: '2026-12-15T12:00:00Z', last_sent: { kind: 'confirmed', sent_at: '2026-12-10T10:00:00Z', sent_by: 'Dina' } }, now),
    ).toBe('reminder');
  });

  it('opens WhatsApp with the whole message', () => {
    expect(whatsAppUrl('971501112233', 'Hi\nthere')).toBe('https://wa.me/971501112233?text=Hi%0Athere');
  });
});

describe('inSentence', () => {
  it('lower-cases "Today" and "Yesterday" inside a sentence; other scripts and dates stay as they are', () => {
    expect(inSentence('Today · 3:56 PM', 'en')).toBe('today · 3:56 PM');
    expect(inSentence("Aujourd'hui · 15:56", 'fr')).toBe("aujourd'hui · 15:56");
    expect(inSentence('Hoje · 9:03 PM', 'pt')).toBe('hoje · 9:03 PM');
    expect(inSentence('16 Dec · 3:56 PM', 'en')).toBe('16 Dec · 3:56 PM');
    expect(inSentence('اليوم · 8:57 م', 'ar')).toBe('اليوم · 8:57 م');
  });
});

describe('booking message for pets (Release 6)', () => {
  const pet = (name: string, at: string, more = {}) => ({ name, scheduled_at: at, staff_name: 'Leo', ready_at: null, picked_up_at: null, services: [{ name: 'Bath' }], ...more });
  const pets = [pet('Rex', '2026-12-15T12:00:00Z'), pet('Luna', '2026-12-15T13:00:00Z', { staff_name: 'Mia' })];

  it('names every pet with its services, at the time the first one starts', async () => {
    const text = bookingMessageText({ ...ctx, scheduled_at: '2026-12-15T13:00:00Z', pets }, 'confirmed', await tOf('en'), 'en', SITE);
    expect(text).toContain('Rex: Bath\nLuna: Bath');
    expect(text).toContain('16:00');
    expect(text).not.toContain('Services:');
    expect(text).not.toContain('Leo'); // two groomers: neither is named for both
  });

  it("ready: a saved report card's link stands alone on its line (Release 6B)", async () => {
    const ready = [{ ...pets[0]!, ready_at: 'x' }];
    const report_cards = [{ id: 'a', pet_name: 'Rex', token: 'abcdefghijklmnopqrstuvwx' }];
    const text = bookingMessageText({ ...ctx, token: null, status: 'in_progress', pets: ready, report_cards }, 'ready', await tOf('en'), 'en', SITE);
    expect(text.split('\n')).toContain(`${SITE}/report-card/abcdefghijklmnopqrstuvwx`);
    expect(text).toContain("Rex's report card");
    // Any other message about the booking stays as it was.
    expect(bookingMessageText({ ...ctx, pets: ready, report_cards }, 'confirmed', await tOf('en'), 'en', SITE)).not.toContain('report-card');
  });

  it('ready: only the pets waiting to be picked up, and no private link', async () => {
    const ready = [{ ...pets[0]!, ready_at: 'x' }, pets[1]!, { ...pet('Max', '2026-12-15T14:00:00Z'), ready_at: 'x', picked_up_at: 'x' }];
    const text = bookingMessageText({ ...ctx, token: null, status: 'in_progress', pets: ready }, 'ready', await tOf('en'), 'en', SITE);
    expect(text).toContain('Ready to be picked up from Al Barsha Gents: Rex\n');
    expect(text).not.toMatch(/Luna|Max|\/booking\//);
    expect(text).not.toContain('report-card');
  });
});

describe('booking message for a group of guests (Release 7 A-2)', () => {
  const guest = (name: string, at: string, more = {}) => ({ name, status: 'booked', scheduled_at: at, staff_name: 'Leo', services: [{ name: 'Haircut' }], ...more });
  const guests = [guest('Omar', '2026-12-15T12:00:00Z'), guest('Ali', '2026-12-15T12:30:00Z', { staff_name: 'Mia' }), guest('Zed', '2026-12-15T13:00:00Z', { status: 'cancelled' })];

  it('names every guest still coming, at the time the first one starts', async () => {
    const text = bookingMessageText({ ...ctx, scheduled_at: '2026-12-15T12:30:00Z', guests }, 'confirmed', await tOf('en'), 'en', SITE);
    expect(text).toContain('Omar: Haircut\nAli: Haircut');
    expect(text).toContain('16:00');
    expect(text).not.toContain('Zed');
    expect(text).not.toContain('Services:');
    expect(text).not.toContain('Leo');
  });
  it('a cancelled group names them all', async () => {
    const gone = guests.map((g) => ({ ...g, status: 'cancelled' }));
    expect(bookingMessageText({ ...ctx, token: null, status: 'cancelled', guests: gone }, 'cancelled', await tOf('en'), 'en', SITE)).toContain('Zed: Haircut');
  });
});
