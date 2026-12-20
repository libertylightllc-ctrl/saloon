import { canGiveBack, pointsTakenBack, type RefundLoyalty } from './refundLoyaltyRules';

const preview: RefundLoyalty = {
  stamps_used: 0,
  points_used: 40,
  points_used_minor: 400,
  sale_points_used: 100,
  give_back: 50,
  given_back_done: false,
  points_used_with_give_back: 10,
};

describe('Give Back Points Used (Release 3.1)', () => {
  it('is offered only when the sale used points that were not given back yet', () => {
    expect(canGiveBack(preview)).toBe(true);
    expect(canGiveBack({ ...preview, given_back_done: true })).toBe(false);
    expect(canGiveBack({ ...preview, sale_points_used: 0 })).toBe(false);
    expect(canGiveBack(undefined)).toBe(false);
  });

  it('with the points given back, the warning names only what the balance still can’t cover', () => {
    expect(pointsTakenBack(preview, false)).toEqual({ points: 40, minor: 400 });
    expect(pointsTakenBack(preview, true)).toEqual({ points: 10, minor: 100 });
    expect(pointsTakenBack({ ...preview, points_used: 0, points_used_minor: 0 }, true)).toEqual({
      points: 0,
      minor: 0,
    });
  });
});
