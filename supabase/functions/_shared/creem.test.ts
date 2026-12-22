import {
  checkoutBody,
  monthsOfProduct,
  PLAN_PRODUCTS,
  priceCheckStart,
  PRODUCTS,
  productFor,
} from './creem';

const PLANS = ['starter', 'advanced', 'team'] as const;
const start = {
  request_id: 'r1',
  mode: 'live' as const,
  plan: 'team' as const,
  months: 3,
  extra_people: 2,
  amount_minor: 5391,
  base_minor: null as unknown as number,
  email: null,
  salon_code: 'ABC123',
};

describe('Creem products of the new plans', () => {
  it('has a live product of its own for every plan and length, none of them an old one', () => {
    const ids = PLANS.flatMap((plan) =>
      [3, 6, 12].map((months) => productFor({ mode: 'live', plan, months })),
    );
    expect(ids.every((id) => /^prod_\w{20,}$/.test(id ?? ''))).toBe(true);
    expect(new Set(ids).size).toBe(9);
    expect(ids.some((id) => Object.values(PRODUCTS.live).includes(id!))).toBe(false);
    expect(Object.keys(PLAN_PRODUCTS.live)).toHaveLength(9);
  });

  it('keeps the old products for salons on the old price', () => {
    expect(productFor({ mode: 'live', plan: 'existing', months: 6 })).toBe(PRODUCTS.live['6m']);
    expect(monthsOfProduct(PRODUCTS.live['6m'])).toBe(6);
  });

  it('always sends the amount from the price list: lower-price countries and extra people need no other product', () => {
    const body = checkoutBody(start, productFor(start)!, 'https://example.test');
    expect(body).toMatchObject({
      product_id: PLAN_PRODUCTS.live.team_3m,
      units: 1,
      custom_price: 5391,
    });
  });

  it('opens a price check at the list price, for no salon', () => {
    const prices = [
      { price_list: 'standard', plan: 'starter', months: 3, branch_minor: 2997 },
      { price_list: 'lower', plan: 'starter', months: 3, branch_minor: 1497 },
      { price_list: 'existing', plan: 'existing', months: 3, branch_minor: 4197 },
    ];
    const check = priceCheckStart(prices, { list: 'lower', plan: 'starter', months: 3 }, 'x')!;
    expect(checkoutBody(check, productFor(check)!, 'https://example.test')).toMatchObject({
      product_id: PLAN_PRODUCTS.live.starter_3m,
      request_id: 'price-check-x',
      custom_price: 1497,
      metadata: { salon_code: 'price-check' },
    });
    expect(priceCheckStart(prices, { list: 'lower', plan: 'team', months: 3 }, 'x')).toBeNull();
    expect(priceCheckStart(prices, { list: 'existing', plan: 'existing', months: 3 }, 'x')).toBeNull();
  });
});
