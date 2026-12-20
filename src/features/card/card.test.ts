import type { TFunction } from 'i18next';

import { i18n, initI18n } from '@/lib/i18n';

import { cardI18n, cardLanguage } from './CardLanguage';
import { CARD_PAGE, cardHtml } from './cardPdf';
import {
  cardLink,
  cardTitleKey,
  MEMBER_TONE,
  memberStateLabel,
  stampCircles,
  visitsValue,
} from './cardView';
import type { CardMembership, PublicCard } from './types';

const words: Record<string, string> = {
  'prepaid.common.statusActive': 'Active',
  'status.due_soon': 'Due Soon',
  'prepaid.common.gracePeriod': 'Grace Period',
  'prepaid.common.paused': 'Paused',
  'status.cancelled': 'Cancelled',
  'prepaid.common.unlimited': 'Unlimited',
  'card.terms': 'Terms',
  'card.membershipCard': 'Membership Card',
  'card.loyaltyCard': 'Loyalty Card',
};
const t = ((key: string, values?: Record<string, unknown>) =>
  key === 'prepaid.common.pausedUntil'
    ? `Paused Until ${String(values?.date)}`
    : (words[key] ?? key)) as unknown as TFunction;

const membership = (over: Partial<CardMembership> = {}): CardMembership => ({
  name: 'Blow-Dry Club',
  benefit: 'visits',
  starts_on: '2026-11-01',
  state: 'active',
  visits_per_month: 4,
  visits_left: 3,
  due_on: '2027-01-01',
  cancelled: false,
  ...over,
});

const card = (over: Partial<PublicCard> = {}): PublicCard => ({
  kind: 'membership',
  salon: { name: 'Jumeirah Ladies Salon & Spa', branch_name: 'Jumeirah', phone: '+971 4 123 4567' },
  language: 'en',
  currency: 'AED',
  today: '2026-12-20',
  customer: { name: 'Fatima Ali', number: 42 },
  membership: membership({ terms: 'Not shared · one visit a day' }),
  ...over,
});

describe('member card', () => {
  it('colours the badge as the owner asked, and a travel pause grey', () => {
    expect(MEMBER_TONE).toEqual({
      active: 'success',
      due_soon: 'warning',
      grace: 'orange',
      paused: 'error',
      held: 'neutral',
      cancelled: 'neutral',
    });
  });

  it('names each state, with the date a travel pause ends', () => {
    const date = (d: string) => `<${d}>`;
    expect(memberStateLabel({ state: 'active' }, t, date)).toBe('Active');
    expect(memberStateLabel({ state: 'due_soon' }, t, date)).toBe('Due Soon');
    expect(memberStateLabel({ state: 'grace' }, t, date)).toBe('Grace Period');
    expect(memberStateLabel({ state: 'paused' }, t, date)).toBe('Paused');
    expect(memberStateLabel({ state: 'held', held_until: '2027-01-10' }, t, date)).toBe(
      'Paused Until <2027-01-10>',
    );
  });

  it('shows visits left this month, Unlimited, or nothing for a discount', () => {
    expect(visitsValue(membership(), t)).toBe('3 / 4');
    expect(visitsValue(membership({ benefit: 'unlimited' }), t)).toBe('Unlimited');
    expect(
      visitsValue(membership({ benefit: 'percent_off', visits_per_month: undefined }), t),
    ).toBeNull();
    expect(visitsValue(membership({ state: 'cancelled' }), t)).toBeNull();
  });

  it('fills as many stamps as she has, never more than the card holds', () => {
    expect(stampCircles(3, 5)).toEqual([true, true, true, false, false]);
    expect(stampCircles(9, 5)).toEqual([true, true, true, true, true]);
    expect(stampCircles(0, 0)).toEqual([false]);
  });

  it('is a loyalty card when she has no membership; its link is the private card page', () => {
    expect(cardTitleKey({ kind: 'membership' })).toBe('card.membershipCard');
    expect(cardTitleKey({ kind: 'loyalty' })).toBe('card.loyaltyCard');
    expect(cardLink('https://www.saloqo.com/', 'abcdefghijklmnopqrstuvwx')).toBe(
      'https://www.saloqo.com/card/abcdefghijklmnopqrstuvwx',
    );
  });
});

describe('printable card', () => {
  const look = {
    band: '#0B1220',
    onBand: '#FFFFFF',
    muted: '#B8C4D0',
    mark: '#8FE3D4',
    font: 'Inter, sans-serif',
  };

  it('is bank-card size, front and back, with the customer number and terms', () => {
    const html = cardHtml(card(), 'https://www.saloqo.com/card/x', { t, rtl: false, look });
    expect(html).toContain('@page { size: 85.6mm 54mm; margin: 0; }');
    expect(html.match(/class="page /g)).toHaveLength(2);
    expect(html).toContain('Fatima Ali');
    expect(html).toContain('C-0042');
    expect(html).toContain('Membership Card');
    expect(html).toContain('Not shared · one visit a day');
    expect(html).toContain('<svg');
    expect(html).toContain('dir="ltr"');
    expect(CARD_PAGE).toEqual({ width: 243, height: 153 });
  });

  it('is right to left in Arabic and Urdu, and escapes names', () => {
    const html = cardHtml(card({ customer: { name: 'Sara <b>', number: 7 } }), 'x', {
      t,
      rtl: true,
      look,
    });
    expect(html).toContain('dir="rtl"');
    expect(html).toContain('Sara &lt;b&gt;');
    expect(html).not.toContain('Sara <b>');
    // The number reads left to right but stays on the card's side, under the name; typed text keeps its own direction.
    expect(html).toContain('<div class="number"><bdi dir="ltr">C-0007</bdi></div>');
    expect(html).toContain('<bdi>Not shared · one visit a day</bdi>');
    expect(html).not.toMatch(/direction: ltr/);
  });

  it('a loyalty card has no membership line or terms', () => {
    const html = cardHtml(card({ kind: 'loyalty', membership: undefined }), 'x', {
      t,
      rtl: false,
      look,
    });
    expect(html).toContain('Loyalty Card');
    expect(html).not.toContain('Terms');
  });
});

describe('card language', () => {
  beforeAll(async () => {
    await initI18n('en');
  });

  it("is the salon's language, or the reader's when the salon's isn't one the app speaks", () => {
    expect(cardLanguage('ur', 'en')).toBe('ur');
    expect(cardLanguage(null, 'ar')).toBe('ar');
    expect(cardLanguage('de', 'xx')).toBe('en');
  });

  it("draws the card in the salon's language without changing the app's", async () => {
    const ar = await cardI18n('ar');
    expect(ar.language).toBe('ar');
    expect(ar.t('card.loyaltyCard')).not.toBe('Loyalty Card');
    expect(i18n.language).toBe('en');
    expect(i18n.t('card.loyaltyCard')).toBe('Loyalty Card');
  });
});
