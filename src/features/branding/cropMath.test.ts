import {
  centredView,
  clampView,
  cropPlan,
  dragView,
  fitWithin,
  MAX_ZOOM,
  roughlySquare,
  shownSize,
  SQUARE_SIDE,
  wholeBox,
  wholeZoom,
  zoomView,
  type CropView,
} from './cropMath';

const wide: CropView = centredView(300, 1200, 400); // a 3 : 1 logo under a 300-point frame
const square: CropView = centredView(300, 512, 512);
/** The wide logo filling the frame (zoom 1), as a roughly square one starts. */
const wideFilled: CropView = zoomView(wide, 1);

describe("the logo's crop (logo brief, 16 Dec 2026)", () => {
  it('a roughly square logo starts filling the frame; any other starts whole (the owner, 16 Dec)', () => {
    expect(roughlySquare(400, 500)).toBe(true); // 4 : 5
    expect(roughlySquare(500, 400)).toBe(true); // 5 : 4
    expect(roughlySquare(400, 520)).toBe(false);
    expect(roughlySquare(600, 200)).toBe(false); // a name-only logo
    expect(square.zoom).toBe(1);
    expect(cropPlan(square)).toEqual({ crop: { originX: 0, originY: 0, width: 512, height: 512 }, size: { width: 512, height: 512 }, at: { x: 0, y: 0 } });
    expect(wide.zoom).toBe(wide.min);
    expect(wide.min).toBeCloseTo(wholeZoom(1200, 400));
  });

  it('zoomed out all the way, a wide logo sits whole in the circle, with air, on white', () => {
    const shown = shownSize(wide);
    // Its corners on a circle 88% as wide as the frame, as an older wide logo shows in its circle.
    expect(Math.hypot(shown.width, shown.height)).toBeCloseTo(0.88 * 300);
    const plan = cropPlan(wide);
    expect(plan.crop).toEqual({ originX: 0, originY: 0, width: 1200, height: 400 });
    // As the circles size a whole logo: wholeBox gives the same shape at the same scale.
    const box = wholeBox(SQUARE_SIDE, 3);
    expect(Math.abs(plan.size.width - box.width)).toBeLessThanOrEqual(2);
    expect(Math.abs(plan.size.height - box.height)).toBeLessThanOrEqual(2);
    // Centred in the white square.
    expect(Math.abs(plan.at.x * 2 + plan.size.width - SQUARE_SIDE)).toBeLessThanOrEqual(1);
    expect(Math.abs(plan.at.y * 2 + plan.size.height - SQUARE_SIDE)).toBeLessThanOrEqual(1);
    // Never smaller than whole.
    expect(zoomView(wide, 0.01).zoom).toBe(wide.min);
  });

  it('filling the frame, a drag stops at the picture’s edge', () => {
    expect(cropPlan(wideFilled).crop).toEqual({ originX: 400, originY: 0, width: 400, height: 400 });
    expect(dragView(wideFilled, 1000, 50)).toMatchObject({ x: 300, y: 0 });
    expect(dragView(wideFilled, -1000, -50)).toMatchObject({ x: -300, y: 0 });
    expect(cropPlan(dragView(wideFilled, 1000, 0)).crop).toEqual({ originX: 0, originY: 0, width: 400, height: 400 });
    expect(cropPlan(dragView(wideFilled, -1000, 0)).crop).toEqual({ originX: 800, originY: 0, width: 400, height: 400 });
  });

  it('smaller than the frame one way, the picture stays in the middle that way', () => {
    // Half way out: 0.5 × 300 = 150 points tall in a 300-point frame, 450 wide.
    const half = zoomView(wide, 0.5);
    expect(dragView(half, 0, 1000).y).toBe(0);
    expect(dragView(half, 1000, 0).x).toBe(75);
    const moved = cropPlan(dragView(half, 1000, 1000));
    expect(Math.abs(moved.at.y * 2 + moved.size.height - SQUARE_SIDE)).toBeLessThanOrEqual(1);
    expect(moved.size.width).toBe(SQUARE_SIDE);
    expect(moved.crop.originX).toBe(0);
    // Dragged, then zoomed out all the way: back in the middle, whole inside the circle.
    expect(zoomView(dragView(wideFilled, 300, 0), 0.01)).toMatchObject({ x: 0, y: 0, zoom: wide.min });
  });

  it('zooms up to 4 times, keeping the spot under the middle of the frame', () => {
    expect(zoomView(wide, 9).zoom).toBe(MAX_ZOOM);
    // Filling the frame and moved 150 points (200 px) right: the spot at x = 400 of the picture is under the middle.
    const moved = dragView(wideFilled, 150, 0);
    const closer = cropPlan(zoomView(moved, 2)).crop;
    expect(closer.width).toBe(200);
    expect(closer.originX + closer.width / 2).toBe(400);
    expect(zoomView(zoomView(moved, 2), 1)).toMatchObject({ x: 150, y: 0, zoom: 1 });
  });

  it('never cuts outside the picture, and always makes the whole square, whatever it is given', () => {
    for (const view of [
      { ...wide, x: Number.NaN, y: 1e9, zoom: Number.POSITIVE_INFINITY },
      { ...wide, x: -1e9, y: 1e9, zoom: 0 },
      { ...square, zoom: 4, x: -999, y: 999 },
      centredView(240, 240, 240),
      centredView(300, 600, 200),
      centredView(300, 200, 900),
      centredView(300, 1200, 400, false),
    ]) {
      const { crop, size, at } = cropPlan(view);
      expect(crop.originX).toBeGreaterThanOrEqual(0);
      expect(crop.originY).toBeGreaterThanOrEqual(0);
      expect(crop.originX + crop.width).toBeLessThanOrEqual(view.width);
      expect(crop.originY + crop.height).toBeLessThanOrEqual(view.height);
      expect(at.x + size.width).toBeLessThanOrEqual(SQUARE_SIDE);
      expect(at.y + size.height).toBeLessThanOrEqual(SQUARE_SIDE);
      expect(Math.min(at.x, at.y)).toBeGreaterThanOrEqual(0);
      expect(clampView(view).zoom).toBeLessThanOrEqual(MAX_ZOOM);
    }
  });

  it('where white cannot be added (the phone apps), the picture always fills the frame', () => {
    const phone = centredView(300, 1200, 400, false);
    expect([phone.zoom, phone.min]).toEqual([1, 1]);
    expect(zoomView(phone, 0.3).zoom).toBe(1);
    expect(cropPlan(phone).size).toEqual({ width: SQUARE_SIDE, height: SQUARE_SIDE });
  });

  it('keeps the picture for cropping again at most 1600 px on its longest side, never enlarged', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(600, 200, 1600)).toEqual({ width: 600, height: 200 });
  });
});
