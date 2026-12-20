/**
 * refund_loyalty_preview's answer (migration 174) and what the refund sheet makes of it: whether to offer Give Back
 * Points Used, and the points a refund takes back that the customer already used, with or without the give back.
 * Pure; tested in refundLoyalty.test.ts.
 */
export interface RefundLoyalty {
  stamps_used: number;
  points_used: number;
  points_used_minor: number;
  /** The points the sale used (sale refunds only; 0 otherwise). */
  sale_points_used: number;
  /** The points Give Back Points Used would give back for this amount (rounded down). */
  give_back: number;
  /** The sale's points were given back already (by an earlier refund). */
  given_back_done: boolean;
  /** Like points_used, with the points given back: the customer's balance covers more of what comes back off. */
  points_used_with_give_back: number;
}

/** Whether to offer Give Back Points Used: the sale used points and they were not given back yet. */
export const canGiveBack = (r: RefundLoyalty | undefined): boolean =>
  Boolean(r && r.sale_points_used > 0 && !r.given_back_done);

/** The points (and their worth) a refund takes back that the customer already used, with or without the give back. */
export function pointsTakenBack(
  r: RefundLoyalty,
  giveBack: boolean,
): { points: number; minor: number } {
  if (!giveBack || r.points_used <= 0) return { points: r.points_used, minor: r.points_used_minor };
  const points = Math.min(r.points_used_with_give_back, r.points_used);
  return { points, minor: Math.round((r.points_used_minor * points) / r.points_used) };
}
