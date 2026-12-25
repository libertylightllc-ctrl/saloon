/**
 * The Gift Cards page (Release 3.1): Active / Used Up, what each use says and where it links, and the search by code,
 * customer name or phone.
 */
import { filterGiftCards, isExpired, isUsedUp, toGiftCard, type GiftCardRow } from './list';

const row = (over: Partial<GiftCardRow> = {}): GiftCardRow => ({
  id: 'g1',
  code: 'AB12-CD34',
  initial_minor: 10_000,
  balance_minor: 10_000,
  status: 'active',
  created_at: '2026-12-01T10:00:00Z',
  sale_id: 's-sold',
  import_id: null,
  old_code: null,
  token: 'abcdefghijklmnopqrstuvwx',
  from_name: null,
  recipient_name: null,
  message: null,
  expires_on: null,
  branch_id: 'b1',
  customers: { name: 'Fatima Ali', phone: '+971 50 123 4567', language: null },
  gift_card_uses: [],
  ...over,
});

describe('a card brought in from another app (Release 5B)', () => {
  const card = toGiftCard(
    row({
      sale_id: null,
      import_id: 'i1',
      old_code: 'OLD 77-X',
      balance_minor: 0,
      status: 'cancelled',
      gift_card_uses: [{ id: 'u1', amount_minor: -10_000, created_at: '2026-12-05T10:00:00Z', sale_id: null, refund_id: null, sales: null, refunds: null }],
    }),
  );
  it('has no sale, says its balance was cancelled, and is found by its old code', () => {
    expect(card).toMatchObject({ imported: true, sale_id: null, uses: [{ kind: 'cancelled', amount_minor: 10_000, sale_id: null }] });
    expect(filterGiftCards([card], 'usedUp', 'old77')).toHaveLength(1);
  });
});

describe('gift card uses', () => {
  it('reads a use at a sale and a refund, oldest first, with the sale each links to', () => {
    const card = toGiftCard(
      row({
        balance_minor: 0,
        status: 'cancelled',
        gift_card_uses: [
          {
            id: 'u2',
            amount_minor: -7_000,
            created_at: '2026-12-05T10:00:00Z',
            sale_id: null,
            refund_id: 'r1',
            sales: null,
            refunds: { sale_id: 's-sold', sales: { number: 4, receipt_no: 'INV-4' } },
          },
          {
            id: 'u1',
            amount_minor: -3_000,
            created_at: '2026-12-02T10:00:00Z',
            sale_id: 's-paid',
            refund_id: null,
            sales: { number: 7, receipt_no: null },
            refunds: null,
          },
        ],
      }),
    );
    expect(card.uses).toEqual([
      {
        id: 'u1',
        kind: 'used',
        amount_minor: 3_000,
        created_at: '2026-12-02T10:00:00Z',
        sale_id: 's-paid',
        sale: { number: 7, receipt_no: null },
      },
      {
        id: 'u2',
        kind: 'putBack',
        amount_minor: 7_000,
        created_at: '2026-12-05T10:00:00Z',
        sale_id: 's-sold',
        sale: { number: 4, receipt_no: 'INV-4' },
      },
    ]);
    expect(card.cancelled).toBe(true);
  });

  it('counts money put back on the card as a refund, and a sale that cannot be read links nowhere', () => {
    const card = toGiftCard(
      row({
        gift_card_uses: [
          {
            id: 'u1',
            amount_minor: 2_000,
            created_at: '2026-12-03T10:00:00Z',
            sale_id: null,
            refund_id: 'r9',
            sales: null,
            refunds: null,
          },
        ],
      }),
    );
    expect(card.uses[0]).toMatchObject({
      kind: 'putBack',
      amount_minor: 2_000,
      sale_id: null,
      sale: null,
    });
  });
});

describe('Used Up', () => {
  it('is a card with nothing left or a cancelled one', () => {
    expect(isUsedUp({ balance_minor: 0, cancelled: false })).toBe(true);
    expect(isUsedUp({ balance_minor: 500, cancelled: true })).toBe(true);
    expect(isUsedUp({ balance_minor: 1, cancelled: false })).toBe(false);
  });
});

describe('the search and tabs', () => {
  const cards = [
    toGiftCard(row()),
    toGiftCard(
      row({ id: 'g2', code: 'ZX98-QW76', customers: { name: 'Sara Khan', phone: '050 765 4321', language: null } }),
    ),
    toGiftCard(row({ id: 'g3', code: 'MN45-OP67', customers: null, balance_minor: 0 })),
  ];
  it('finds a gift card by the name it is for or from', () => {
    const gift = toGiftCard(row({ id: 'g4', from_name: 'Omar', recipient_name: 'Huda' }));
    expect(filterGiftCards([...cards, gift], 'active', 'huda').map((c) => c.id)).toEqual(['g4']);
    expect(filterGiftCards([...cards, gift], 'active', 'omar').map((c) => c.id)).toEqual(['g4']);
  });

  it('has ended the day after its last day, not on it', () => {
    expect(isExpired({ expires_on: '2026-12-22' }, '2026-12-23')).toBe(true);
    expect(isExpired({ expires_on: '2026-12-23' }, '2026-12-23')).toBe(false);
    expect(isExpired({ expires_on: null }, '2026-12-23')).toBe(false);
  });

  const ids = (list: ReturnType<typeof filterGiftCards>) => list.map((c) => c.id);

  it('puts each card in its tab, in the order given', () => {
    expect(ids(filterGiftCards(cards, 'active', ''))).toEqual(['g1', 'g2']);
    expect(ids(filterGiftCards(cards, 'usedUp', '  '))).toEqual(['g3']);
  });

  it('finds a code with or without its dash, in any case', () => {
    expect(ids(filterGiftCards(cards, 'active', 'ab12-cd34'))).toEqual(['g1']);
    expect(ids(filterGiftCards(cards, 'active', 'zx98qw'))).toEqual(['g2']);
    expect(ids(filterGiftCards(cards, 'usedUp', 'MN45'))).toEqual(['g3']);
  });

  it('finds a customer by part of the name', () => {
    expect(ids(filterGiftCards(cards, 'active', 'fatima'))).toEqual(['g1']);
    expect(ids(filterGiftCards(cards, 'active', 'KHAN'))).toEqual(['g2']);
  });

  it('finds a phone by its digits, however it was typed (Arabic digits too)', () => {
    expect(ids(filterGiftCards(cards, 'active', '123 45'))).toEqual(['g1']);
    expect(ids(filterGiftCards(cards, 'active', '٧٦٥٤٣'))).toEqual(['g2']);
    expect(ids(filterGiftCards(cards, 'active', '+971'))).toEqual(['g1']);
  });

  it('finds nothing for a search that matches no card', () => {
    expect(filterGiftCards(cards, 'active', 'nobody')).toEqual([]);
    expect(filterGiftCards(cards, 'usedUp', 'fatima')).toEqual([]);
  });
});
