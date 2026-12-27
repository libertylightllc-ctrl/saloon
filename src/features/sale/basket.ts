/**
 * The basket and its totals. Same maths as the create_sale RPC: the tax by country (tax_compute, the app's
 * features/tax/engine.ts) once its data is loaded, else the branch's one rate (included, 5/105 for 5% VAT, or added
 * on top); discount capped at the subtotal; deposit, then a gift card, applied up to the total; cash rounding when
 * paid in cash. What the screen shows is what the server charges; the server stays the authority.
 */
import { cashRounding, type TaxLineInput, type TaxResult } from '@/features/tax/engine';
import type { SalePet } from '@/features/pets/petSale';
import type { TaxCategory, TaxLine } from '@/features/tax/types';
import {
  secondTaxShare,
  subtract,
  sum,
  vatFromInclusive,
  vatOnTop,
  type Minor,
  type TaxRate,
} from '@/lib/money';

import {
  lineGross,
  ownDiscounts,
  splitLast,
  type LineUse,
  type SaleRewards,
  type TaxPart,
} from './benefitLines';
import { withServerLines } from './checkoutRules';
import type { SaleAddOn } from './saleAddOns';
import { travelTaxLines, type TravelFee } from './travelLine';

/**
 * The tax checkout charges: a rate, included in the prices or added at the till; and a second tax beside it (Canada's
 * PST, RST or QST next to the GST), charged together and shown apart.
 */
export interface TaxRule {
  rateBps: TaxRate;
  inclusive: boolean;
  rate2Bps?: TaxRate;
}

/** The tax by country for the basket (features/tax/useTaxData.ts → useBasketTax). */
export interface BasketTax {
  compute: (lines: TaxLineInput[], saleDiscount: Minor, tip: Minor) => TaxResult;
  categoryOf: (line: BasketLine) => { category: TaxCategory; gstRate: number | null };
  /** A service's usual price on the list (a session used at a home visit weighs the travel fee's tax with it). */
  usualPrice?: (serviceId: string) => Minor | undefined;
  /** Cash rounding step in minor units (Canada and Australia 5, New Zealand 10), or null. */
  cashStep: number | null;
}

export interface BasketLine {
  key: string;
  /**
   * gift_card: a gift card sold (no tax; its code is made when the sale is saved). package, membership: one sold
   * (Release 3), taxed on its parts. joining_fee: a new membership's joining fee (Release 3.1), never sent: create_sale
   * adds it itself (checkoutRules.ts).
   */
  kind: 'service' | 'retail' | 'custom' | 'gift_card' | 'package' | 'membership' | 'joining_fee';
  /** A line typed at the till: what it is for tax (a product, or the salon's usual service when not said). */
  category?: TaxCategory;
  serviceId?: string;
  itemId?: string;
  /** Retail: the unit, so the stock line reads "Argan Hair Oil 2 pc". */
  unit?: string;
  name: string;
  unitPriceMinor: Minor;
  qty: number;
  /** A service whose price was changed at checkout (sent to the server; needs a reason or a PIN, brief B2). */
  priceChanged?: boolean;
  /** A service from the booking being completed: charged at the price the booking showed (migration 177). */
  booked?: boolean;
  /** Release 6B: another bather than the booking's (null: nobody, one person did it all), who groomed, and the bath's part. */
  batherId?: string | null;
  employeeId?: string | null;
  bathBps?: number;
  /** A gift card sold: who it is from and for, and a message (all optional; on its page). */
  gift?: { from: string; to: string; message: string };
  packageId?: string;
  membershipId?: string;
  /** A package sold: whether it can be used at a home visit (Release 4). */
  atHome?: boolean;
  /** The next month of the customer's own membership. */
  customerMembershipId?: string;
  /** A new membership: its plan's joining fee, charged once with the first month (Release 3.1, H 31). */
  joiningFeeMinor?: Minor | null;
  /** A package or membership sold: what its price is split over for tax. */
  parts?: TaxPart[];
  /** A service paid with a package session, a membership visit, or the membership's % off. */
  use?: LineUse;
  /** Release 7: the add-ons of a service; in the totals each is a line of its own (`optionOf`: its service's line). */
  addOns?: SaleAddOn[];
  optionOf?: string;
  /** At a pet grooming salon (Release 6): the pet it is for, whose size prices it. Elsewhere a guest of a group. */
  pet?: SalePet;
}

export interface Totals {
  /** Every line's price, the travel fee included. */
  subtotal: Minor;
  /** Release 4: the travel fee inside `subtotal`; discounts and points never touch it. */
  travel: Minor;
  /** Every discount: the bill's own and the lines' (below). */
  discount: Minor;
  /**
   * Release 3: the lines' discounts inside `discount` (a membership's % off, the stamp card's reward, points). The server
   * takes them from the lines; only the rest is the bill's discount, and only that counts against the discount limit.
   */
  ownDiscount: Minor;
  /** After discount, with any tax added at the till. */
  net: Minor;
  /** All the tax, the second tax included. */
  vat: Minor;
  /** The second tax's share of `vat` (0 without one). */
  tax2: Minor;
  /** The tax was added on top of the prices (not included in them). */
  taxAdded: boolean;
  tip: Minor;
  total: Minor;
  depositApplied: Minor;
  /** Taken off a gift card. */
  giftCard: Minor;
  /** Cash rounding (paid all in cash where the smallest coins are gone): + or -, never part of the tax. */
  rounding: Minor;
  due: Minor;
  count: number;
  /** Each tax charged (tax by country); empty with the branch's one rate. */
  taxes: TaxLine[];
  /** tax, no_tax or payment_record (tax by country); null with the branch's one rate. */
  mode: TaxResult['mode'] | null;
}

export interface BasketOptions {
  discount?: Minor | null;
  tip?: Minor | null;
  tax: TaxRule | null;
  engine?: BasketTax | null;
  deposit?: Minor | null;
  /** What the customer wants taken off a gift card (up to what is left to pay; never when selling gift cards). */
  giftCard?: Minor | null;
  /** Paid all in cash: rounded where the country does. */
  cash?: boolean;
  /** The stamp card's reward and points used (Release 3). */
  rewards?: SaleRewards;
  /** A home visit's travel fee (Release 4), as booked. */
  travel?: TravelFee | null;
}

/** A line the customer counts: not the joining fee that comes with a membership, nor an add-on. */
const counted = (lines: readonly BasketLine[]) =>
  lines.reduce((n, l) => n + (l.kind === 'joining_fee' || l.optionOf ? 0 : l.qty), 0);

/** The basket's totals, with the add-ons and joining fees as create_sale adds them (after the lines sent). */
export function basketTotals(basket: readonly BasketLine[], opts: BasketOptions): Totals {
  const lines = withServerLines(basket);
  if (opts.engine) return engineTotals(lines, opts.engine, opts);
  const subtotal = sum(lines.map(lineGross));
  const own = sum([...ownDiscounts(lines, opts.rewards).values()]);
  const discount = own + Math.min(Math.max(opts.discount ?? 0, 0), subtotal - own);
  const travel = lines.length ? (opts.travel?.fee ?? 0) : 0;
  const untaxed = opts.travel?.tax === 'none' ? travel : 0;
  const afterDiscount = subtract(subtotal, discount) + travel - untaxed;
  const rate2 = opts.tax?.rate2Bps ?? 0;
  const rate = (opts.tax?.rateBps ?? 0) + rate2;
  const tax = opts.tax && rate > 0 ? opts.tax : null;
  const taxAdded = tax !== null && !tax.inclusive;
  const vat = !tax
    ? 0
    : tax.inclusive
      ? vatFromInclusive(afterDiscount, rate)
      : vatOnTop(afterDiscount, rate);
  const tax2 = tax ? secondTaxShare(vat, tax.rateBps, rate2) : 0;
  const net = (taxAdded ? afterDiscount + vat : afterDiscount) + untaxed;
  const tip = Math.max(opts.tip ?? 0, 0);
  const total = net + tip;
  const depositApplied = Math.min(Math.max(opts.deposit ?? 0, 0), total);
  return {
    subtotal: subtotal + travel,
    travel,
    discount,
    ownDiscount: own,
    net,
    vat,
    tax2,
    taxAdded,
    tip,
    total,
    depositApplied,
    giftCard: 0,
    rounding: 0,
    due: total - depositApplied,
    count: counted(lines),
    taxes: [],
    mode: null,
  };
}

function engineTotals(
  lines: readonly BasketLine[],
  engine: BasketTax,
  opts: BasketOptions,
): Totals {
  const own = ownDiscounts(lines, opts.rewards);
  const travel = lines.length && opts.travel && opts.travel.fee > 0 ? opts.travel : null;
  const goods = lines.flatMap((l): TaxLineInput[] => {
    const gross = lineGross(l);
    const discount = own.get(l.key) ?? 0;
    if (!l.parts?.length) return [{ gross, discount, ...engine.categoryOf(l) }];
    const weights = l.parts.map((p) => p.weight);
    const grossParts = splitLast(gross, weights);
    const discountParts = splitLast(discount, weights);
    return l.parts.map((p, i) => ({
      gross: grossParts[i]!,
      discount: discountParts[i]!,
      ...engine.categoryOf(
        p.serviceId
          ? {
              key: '',
              kind: 'service',
              serviceId: p.serviceId,
              name: p.name,
              unitPriceMinor: 0,
              qty: 1,
            }
          : {
              key: '',
              kind: 'custom',
              name: p.name,
              unitPriceMinor: 0,
              qty: 1,
              ...(p.category ? { category: p.category } : {}),
            },
      ),
    }));
  });
  const r = engine.compute(
    travel ? [...goods, ...travelTaxLines(travel, lines, engine)] : goods,
    Math.max(opts.discount ?? 0, 0),
    Math.max(opts.tip ?? 0, 0),
  );
  const depositApplied = Math.min(Math.max(opts.deposit ?? 0, 0), r.total);
  const sellsGiftCard = lines.some((l) => l.kind === 'gift_card');
  const giftCard = sellsGiftCard
    ? 0
    : Math.min(Math.max(opts.giftCard ?? 0, 0), r.total - depositApplied);
  const left = r.total - depositApplied - giftCard;
  const rounding = opts.cash ? cashRounding(left, engine.cashStep) : 0;
  return {
    subtotal: r.subtotal,
    travel: travel?.fee ?? 0,
    discount: r.discount,
    ownDiscount: sum([...own.values()]),
    net: r.totalBeforeTip,
    vat: r.tax,
    tax2: sum(r.taxes.filter((t) => t.ledger === 'tax2').map((t) => t.amount_minor)),
    taxAdded: !r.inclusive && r.tax > 0,
    tip: r.tip,
    total: r.total,
    depositApplied,
    giftCard,
    rounding,
    due: left + rounding,
    count: counted(lines),
    taxes: r.taxes,
    mode: r.mode,
  };
}

/** The discount as basis points of the subtotal, rounded up (as create_sale counts it for an approval). */
export function discountBps(discount: Minor, subtotal: Minor): number {
  return subtotal > 0 && discount > 0 ? Math.ceil((discount * 10000) / subtotal) : 0;
}

/** A discount above the branch's limit (brief B3), decided as the server decides it. */
export function overDiscountLimit(discount: Minor, subtotal: Minor, limitBps: number): boolean {
  return discount > 0 && discount * 10000 > limitBps * subtotal;
}

/**
 * How far service prices were changed at checkout, all lines together, against the price list (as create_sale counts
 * it): what a manager's reason or PIN must cover. `listPrice` gives a service's price on the list.
 */
export function priceChange(
  lines: readonly BasketLine[],
  listPrice: (serviceId: string, pet?: SalePet) => Minor | undefined,
): Minor {
  return sum(
    lines
      .filter((l) => l.kind === 'service' && l.priceChanged && l.serviceId)
      .map((l) => {
        const list = listPrice(l.serviceId!, l.pet) ?? l.unitPriceMinor;
        return Math.abs(Math.round((l.unitPriceMinor - list) * l.qty));
      }),
  );
}

/**
 * A line's quantity changed, the line added at that quantity, or removed at 0. A package taken off the sale takes its
 * sessions used on this sale with it (they go back to being paid services).
 */
export function withQty(
  all: BasketLine[],
  key: string,
  qty: number,
  add?: BasketLine,
): BasketLine[] {
  if (qty <= 0)
    return all
      .filter((l) => l.key !== key)
      .map((l) =>
        l.use?.kind === 'package_new' && l.use.packageLineKey === key
          ? { ...l, use: undefined }
          : l,
      );
  if (all.some((l) => l.key === key)) return all.map((l) => (l.key === key ? { ...l, qty } : l));
  return add ? [...all, { ...add, qty }] : all;
}

/** "Rex: Bath" at a pet salon, "Sara: Cut" for a guest of a group; the service's name everywhere else. */
export const lineTitle = (l: BasketLine): string => (l.pet?.name ? `${l.pet.name}: ${l.name}` : l.name);

/** What the sale-done sheet names as the payment: none when a session, a visit or a reward left nothing to pay. */
export function paidBy(
  totals: Pick<Totals, 'due' | 'giftCard' | 'depositApplied'>,
  method: string,
): string | null {
  if (totals.due > 0) return method;
  if (totals.giftCard > 0) return 'gift_card';
  return totals.depositApplied > 0 ? 'deposit' : null;
}
