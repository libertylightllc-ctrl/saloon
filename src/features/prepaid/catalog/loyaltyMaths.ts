/**
 * The points rule in the salon's own numbers (Release 3.1, part D): "Earn 200 points for every QAR 200", "100 points =
 * QAR 10 off", and the live example "A visit of QAR 200 earns 200 points = QAR 20 back (10%)". Points are earned as the
 * sale does it (rounded down); money in integer minor units.
 */
export interface PointsRule {
  /** Points earned for every `earnMinor` paid. */
  earn: number;
  earnMinor: number;
  /** `rewardPoints` points give `rewardMinor` off. */
  rewardPoints: number;
  rewardMinor: number;
}

/** The database's limit: at most 1,000 points for each 1 of the currency (as before Release 3.1). */
export function maxEarn(earnMinor: number | null, decimals: number): number {
  if (!earnMinor || earnMinor <= 0) return 1_000_000;
  return Math.max(1, Math.min(1_000_000, Math.floor((1000 * earnMinor) / 10 ** decimals)));
}

/** A visit for the example: the smallest whole number of "for every" amounts that reaches 100 of the currency. */
export function exampleVisit(earnMinor: number, decimals: number): number {
  const hundred = 100 * 10 ** decimals;
  return earnMinor * Math.max(1, Math.ceil(hundred / earnMinor));
}

export interface PointsExample {
  amount: number;
  points: number;
  /** What those points are worth off a later visit. */
  value: number;
  /** The value as a share of the visit, in basis points rounded to a tenth of a percent. */
  bps: number;
}

export function pointsExample(rule: PointsRule, visitMinor: number): PointsExample | null {
  const { earn, earnMinor, rewardPoints, rewardMinor } = rule;
  if (!(earn > 0 && earnMinor > 0 && rewardPoints > 0 && rewardMinor > 0 && visitMinor > 0))
    return null;
  const points = Number((BigInt(visitMinor) * BigInt(earn)) / BigInt(earnMinor));
  const value = Math.round((points * rewardMinor) / rewardPoints);
  const bps = Math.round((value * 10_000) / visitMinor / 10) * 10;
  return { amount: visitMinor, points, value, bps };
}
