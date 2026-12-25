import { createInstance, type TFunction } from 'i18next';

import en from '@/locales/en.json';
import type { BusinessDate } from '@/lib/dates';

import type { PrepaidReportData } from './api';
import { buildPrepaidView, nothingHeld, sectionsOf } from './view';

const D = (s: string) => s as BusinessDate;
const who = { customer_id: 'c1', customer: 'Noor', number: 42, phone: '+97455501234' };
const membership = {
  ...who,
  membership_id: 'm',
  name: 'Blow-dry Club',
  branch: 'Main',
  starts_on: D('2026-10-22'),
  price_minor: 24900,
  visits_left: 2,
  visits_per_month: 4,
};
const data: PrepaidReportData = {
  today: D('2026-12-23'),
  packages: [
    { ...who, id: 'k1', package_id: 'p', name: 'Hair Package', branch: 'Main', sold_on: D('2026-10-01'), valid_until: D('2027-01-10'), items: [{ name: 'Haircut', sessions: 10, left: 7 }], left: 7, owed_minor: 35000 },
    { ...who, id: 'k2', package_id: 'p', name: 'Hair Package', branch: 'Main', sold_on: D('2026-12-01'), valid_until: null, items: [], left: 3, owed_minor: 15000 },
  ],
  memberships: [
    { ...membership, id: 'late', due_on: D('2026-12-20'), state: 'grace' },
    { ...membership, id: 'far', due_on: D('2027-01-22'), state: 'active' },
    { ...membership, id: 'week', due_on: D('2026-12-30'), state: 'active' },
  ],
  gift_cards: [
    { ...who, id: 'g1', ending: 'AB12', to: 'Sara', branch: 'Main', sold_at: '2026-12-20T21:30:00Z', expires_on: null, expired: false, initial_minor: 20000, left_minor: 12100 },
  ],
  points: [{ ...who, points: 899, stamps: 0, value_minor: 4000, last_purchase_at: null }],
  loyalty: { points_on: true, stamps_on: false, stamps_needed: 10 },
  owed: {
    packages_minor: 50000,
    gift_cards_minor: 12100,
    books_packages_minor: 50000,
    books_gift_cards_minor: 12000,
  },
};

describe('Prepaid & Loyalty report', () => {
  let t: TFunction;
  beforeAll(async () => {
    const i18n = createInstance();
    await i18n.init({ lng: 'en', resources: { en: { translation: en } }, interpolation: { escapeValue: false } });
    t = i18n.t;
  });
  const view = (section: Parameters<typeof buildPrepaidView>[1], d = data, phones = true) =>
    buildPrepaidView(d, section, { t, day: (x) => x, at: (iso) => D(iso.slice(0, 10)), phones });

  it('packages: those ending in 30 days are counted and marked; the total agrees with the books', () => {
    const v = view('packages');
    expect(v.kpis.map((k) => [k.key, k.value.replace(/\s/g, ' ')])).toEqual([
      ['running', '2'],
      ['ending', '1'],
      ['sessions', '10'],
      ['owed', expect.stringContaining('500')],
    ]);
    expect(v.rows.map((r) => r.tone)).toEqual(['warning', undefined]);
    expect(v.books).toEqual({ same: true, text: 'The same as in your books (account 2510).' });
  });

  it('gift cards: a difference from the books is said with its amount', () => {
    const books = view('gift_cards').books!;
    expect(books.same).toBe(false);
    expect(books.text).toMatch(/account 2500.*1\.00/);
  });

  it('brought in from another app: no buyer and no price paid; the day is under Brought In', () => {
    const imported = {
      ...data,
      packages: [{ ...data.packages[0]!, imported: true }],
      gift_cards: [{ ...data.gift_cards[0]!, to: null, imported: true }],
    };
    const card = view('gift_cards', imported);
    expect(card.rows[0]!.cells.slice(0, 6)).toEqual(['—', 'AB12', 'Noor · C-0042', expect.stringContaining('121'), '—', 'Brought in on 2026-12-20']);
    const csv = (v: typeof card, heading: string) => v.rows[0]!.csv[v.csvHeader.indexOf(heading)];
    expect([csv(card, 'Sold'), csv(card, 'Brought In'), csv(card, 'Sold For')]).toEqual(['', '2026-12-20', '']);
    expect(csv(view('packages', imported), 'Brought In')).toBe('2026-10-01');
  });

  it('memberships: overdue first, then due this week, then the rest', () => {
    const v = view('memberships');
    expect(v.rows.map((r) => [r.id, r.tone])).toEqual([
      ['late', 'error'],
      ['week', 'warning'],
      ['far', undefined],
    ]);
    expect(v.kpis.map((k) => k.value)).toEqual(['3', '1', '1']);
  });

  it('phones are only in the owner’s CSV; every CSV row matches its header', () => {
    for (const phones of [true, false]) {
      for (const s of sectionsOf(data)) {
        const v = view(s, data, phones);
        for (const r of v.rows) {
          expect([s, r.csv.length]).toEqual([s, v.csvHeader.length]);
          expect([s, r.cells.length]).toEqual([s, v.columns.length]);
          expect(r.csv.includes(who.phone)).toBe(phones);
          expect(r.cells.join()).not.toContain(who.phone);
        }
      }
    }
  });

  it('a manager sees the lists without what is owed', () => {
    const manager = {
      ...data,
      owed: null,
      packages: data.packages.map((k) => ({ ...k, owed_minor: null })),
    };
    for (const s of sectionsOf(manager)) {
      const v = view(s, manager, false);
      expect(v.books).toBeNull();
      expect(v.kpis.map((k) => k.key)).not.toEqual(expect.arrayContaining(['owed']));
      expect(v.kpis.map((k) => k.key)).not.toEqual(expect.arrayContaining(['worth']));
      for (const r of v.rows) expect(r.csv.length).toBe(v.csvHeader.length);
    }
  });

  it('no loyalty: no points list; nothing held at all is known', () => {
    const none = { ...data, points: null, loyalty: null };
    expect(sectionsOf(none)).toEqual(['packages', 'memberships', 'gift_cards']);
    expect(nothingHeld(none)).toBe(false);
    expect(nothingHeld({ ...none, packages: [], memberships: [], gift_cards: [] })).toBe(true);
  });
});
