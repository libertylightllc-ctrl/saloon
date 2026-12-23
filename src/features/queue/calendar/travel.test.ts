import { travelBlocks, withTravel, type CalItem } from './layout';

const visit = (start: number, end: number, before: number, after: number) => ({
  item: { travel_before_min: before, travel_after_min: after } as CalItem,
  start,
  end,
});

it('draws the way there and back, once between two homes, never over a visit', () => {
  expect(travelBlocks([visit(600, 660, 30, 30)])).toEqual([
    { start: 570, end: 600 },
    { start: 660, end: 690 },
  ]);
  expect(travelBlocks([visit(600, 660, 30, 30), visit(690, 750, 30, 30)])).toEqual([
    { start: 570, end: 600 },
    { start: 660, end: 690 },
    { start: 750, end: 780 },
  ]);
  expect(travelBlocks([visit(600, 660, 0, 0)])).toEqual([]);
  expect(withTravel(visit(600, 660, 30, 15).item, [600, 660])).toEqual([570, 675]);
});
