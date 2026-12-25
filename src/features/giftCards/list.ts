/**
 * The Gift Cards page's list: which tab a card is in, what each use says, and the search.
 *
 * Used Up (decided simply, 20 Dec): a card with no money left, or a cancelled one (the sale that sold it was refunded).
 * Every other card is Active.
 *
 * A use is a line of gift_card_uses: money taken off at a sale ("Used AED 50.00 on 20 Dec"), or a refund ("AED 100.00
 * put back on 20 Dec (refund)"): money put back, or the balance taken off when the sale that sold the card was refunded
 * (the money went back to the customer). A balance brought in from another app (Release 5B) and cancelled has neither. Each links to its sale: the sale paid with the card, or the refunded one.
 */
import { normalizeDigits } from '@/lib/money';

export type GiftCardTab = 'active' | 'usedUp';

interface SaleRef {
  number: number;
  receipt_no: string | null;
}

/** A row as the database returns it (gift_cards with its customer and uses). */
export interface GiftCardRow {
  id: string;
  code: string;
  initial_minor: number;
  balance_minor: number;
  status: string;
  created_at: string;
  /** Null for a card brought in from another app (Release 5B), which has `import_id`. */
  sale_id: string | null;
  import_id: string | null;
  /** The other app's code, which still works at this salon. */
  old_code: string | null;
  token: string;
  from_name: string | null;
  recipient_name: string | null;
  message: string | null;
  expires_on: string | null;
  branch_id: string;
  customers: { name: string; phone: string | null; language: string | null } | null;
  gift_card_uses: {
    id: string;
    amount_minor: number;
    created_at: string;
    sale_id: string | null;
    refund_id: string | null;
    sales: SaleRef | null;
    refunds: { sale_id: string; sales: SaleRef | null } | null;
  }[];
}

export interface GiftCardUse {
  id: string;
  kind: 'used' | 'putBack' | 'cancelled';
  /** Always positive: the amount the line names. */
  amount_minor: number;
  created_at: string;
  /** The sale to open, when it can be read. */
  sale_id: string | null;
  sale: SaleRef | null;
}

export interface GiftCard {
  id: string;
  code: string;
  initial_minor: number;
  balance_minor: number;
  cancelled: boolean;
  created_at: string;
  sale_id: string | null;
  /** Brought in from another app; `created_at` is the day it came in. */
  imported: boolean;
  old_code: string | null;
  /** Its page: saloqo.com/gift/<token>. */
  token: string;
  from: string | null;
  to: string | null;
  message: string | null;
  /** The last day it can be used; null: it never ends. */
  expires_on: string | null;
  branch_id: string;
  customer: { name: string; phone: string | null; language: string | null } | null;
  /** Oldest first, as they happened. */
  uses: GiftCardUse[];
}

export function toGiftCard(row: GiftCardRow): GiftCard {
  return {
    id: row.id,
    code: row.code,
    initial_minor: Number(row.initial_minor),
    balance_minor: Number(row.balance_minor),
    cancelled: row.status === 'cancelled',
    created_at: row.created_at,
    sale_id: row.sale_id,
    imported: row.import_id !== null,
    old_code: row.old_code,
    token: row.token,
    from: row.from_name,
    to: row.recipient_name,
    message: row.message,
    expires_on: row.expires_on,
    branch_id: row.branch_id,
    customer: row.customers,
    uses: [...row.gift_card_uses]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((u) => {
        const amount = Number(u.amount_minor);
        const refund = amount > 0 || u.refund_id !== null;
        return {
          id: u.id,
          kind: refund ? 'putBack' : u.sale_id ? 'used' : 'cancelled',
          amount_minor: Math.abs(amount),
          created_at: u.created_at,
          sale_id: u.sale_id ?? u.refunds?.sale_id ?? null,
          sale: u.sales ?? u.refunds?.sales ?? null,
        };
      }),
  };
}

export function isUsedUp(card: Pick<GiftCard, 'balance_minor' | 'cancelled'>): boolean {
  return card.balance_minor <= 0 || card.cancelled;
}

/** Letters and digits only, upper case: "ab12 cd34" finds AB12-CD34. */
const compact = (text: string) =>
  normalizeDigits(text)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
/** A search that is a phone number (digits, spaces, +, -, brackets) is matched on its digits only. */
const PHONE_LIKE = /^[+\d\s()-]+$/;

/** Past its last day on `today` (the branch's day): it can't be used until the owner extends it. */
export const isExpired = (card: Pick<GiftCard, 'expires_on'>, today: string) =>
  card.expires_on !== null && card.expires_on < today;

/** The cards in the tab that match the search (code, customer name or phone, the names on the card), in the order given. */
export function filterGiftCards(cards: GiftCard[], tab: GiftCardTab, search: string): GiftCard[] {
  const inTab = cards.filter((c) => isUsedUp(c) === (tab === 'usedUp'));
  const query = normalizeDigits(search).trim();
  if (!query) return inTab;
  const code = compact(query);
  const name = query.toLocaleLowerCase();
  const digits = PHONE_LIKE.test(query) ? query.replace(/\D/g, '') : '';
  return inTab.filter(
    (c) =>
      (code.length > 0 && [c.code, c.old_code ?? ''].some((x) => compact(x).includes(code))) ||
      [c.customer?.name, c.from, c.to].some((n) => n?.toLocaleLowerCase().includes(name)) ||
      (digits.length > 0 && Boolean(c.customer?.phone?.replace(/\D/g, '').includes(digits))),
  );
}
