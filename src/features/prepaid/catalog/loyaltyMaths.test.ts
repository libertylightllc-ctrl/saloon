import { exampleVisit, maxEarn, pointsExample } from './loyaltyMaths';

describe('pointsExample', () => {
  it("works out the brief's example: earn 200 per QAR 200, 100 points = QAR 10", () => {
    const rule = { earn: 200, earnMinor: 20_000, rewardPoints: 100, rewardMinor: 1_000 };
    const visit = exampleVisit(rule.earnMinor, 2);
    expect(visit).toBe(20_000);
    expect(pointsExample(rule, visit)).toEqual({
      amount: 20_000,
      points: 200,
      value: 2_000,
      bps: 1_000,
    });
  });

  it('rounds the points down, as the sale does', () => {
    // 1 point for every AED 3: an AED 100 visit earns 33 points.
    expect(
      pointsExample({ earn: 1, earnMinor: 300, rewardPoints: 100, rewardMinor: 1_000 }, 10_000)
        ?.points,
    ).toBe(33);
  });

  it('gives the share to a tenth of a percent', () => {
    // 1 point per AED 1, 300 points = AED 10: an AED 100 visit gives back AED 3.33 (3.3%).
    expect(
      pointsExample({ earn: 1, earnMinor: 100, rewardPoints: 300, rewardMinor: 1_000 }, 10_000),
    ).toEqual({
      amount: 10_000,
      points: 100,
      value: 333,
      bps: 330,
    });
  });

  it('waits for every number of the rule', () => {
    expect(
      pointsExample({ earn: 0, earnMinor: 100, rewardPoints: 100, rewardMinor: 1_000 }, 10_000),
    ).toBeNull();
    expect(
      pointsExample({ earn: 1, earnMinor: 0, rewardPoints: 100, rewardMinor: 1_000 }, 10_000),
    ).toBeNull();
    expect(
      pointsExample({ earn: 1, earnMinor: 100, rewardPoints: 0, rewardMinor: 1_000 }, 10_000),
    ).toBeNull();
    expect(
      pointsExample({ earn: 1, earnMinor: 100, rewardPoints: 100, rewardMinor: 0 }, 10_000),
    ).toBeNull();
  });

  it('stays exact with very large numbers', () => {
    expect(
      pointsExample(
        { earn: 1_000_000, earnMinor: 1_000_000_000_000, rewardPoints: 1, rewardMinor: 1 },
        1_000_000_000_000,
      )?.points,
    ).toBe(1_000_000);
  });
});

describe('exampleVisit and maxEarn', () => {
  it('picks a round visit of about 100 of the currency', () => {
    expect(exampleVisit(100, 2)).toBe(10_000); // per AED 1: an AED 100 visit
    expect(exampleVisit(300, 2)).toBe(10_200); // per AED 3: AED 102
    expect(exampleVisit(50_000, 2)).toBe(50_000); // per AED 500: one of them
    expect(exampleVisit(1_000, 3)).toBe(100_000); // per KWD 1: KWD 100
  });

  it('allows at most 1,000 points for each 1 of the currency', () => {
    expect(maxEarn(100, 2)).toBe(1_000);
    expect(maxEarn(20_000, 2)).toBe(200_000);
    expect(maxEarn(1, 2)).toBe(10);
    expect(maxEarn(1_000_000_000_000, 2)).toBe(1_000_000);
    expect(maxEarn(null, 2)).toBe(1_000_000);
  });
});
