import { centredView, clampView, cropRect, dragView, fitWithin, MAX_ZOOM, shownSize, zoomView, type CropView } from './cropMath';

const wide: CropView = centredView(300, 1200, 400); // a 3 : 1 logo under a 300-point frame
const square: CropView = centredView(300, 512, 512);

describe("the logo's crop (logo brief, 16 Dec 2026)", () => {
  it('starts centred, the shorter side filling the frame (like a profile picture)', () => {
    expect(shownSize(wide)).toEqual({ width: 900, height: 300 });
    // The middle third of the wide logo: 400 × 400 from x = 400.
    expect(cropRect(wide)).toEqual({ originX: 400, originY: 0, width: 400, height: 400 });
    expect(cropRect(square)).toEqual({ originX: 0, originY: 0, width: 512, height: 512 });
  });

  it('always covers the frame: a drag stops at the picture’s edge', () => {
    // The wide logo can move 300 points either way, and not at all up or down.
    expect(dragView(wide, 1000, 50)).toMatchObject({ x: 300, y: 0 });
    expect(dragView(wide, -1000, -50)).toMatchObject({ x: -300, y: 0 });
    expect(cropRect(dragView(wide, 1000, 0))).toEqual({ originX: 0, originY: 0, width: 400, height: 400 });
    expect(cropRect(dragView(wide, -1000, 0))).toEqual({ originX: 800, originY: 0, width: 400, height: 400 });
  });

  it('zooms between 1 and 4 times, keeping the spot under the middle of the frame', () => {
    expect(zoomView(wide, 0.2).zoom).toBe(1);
    expect(zoomView(wide, 9).zoom).toBe(MAX_ZOOM);
    // Moved 150 points (200 px) to the right: the spot at x = 400 of the picture is under the middle.
    const moved = dragView(wide, 150, 0);
    const closer = zoomView(moved, 2);
    const rect = cropRect(closer);
    expect(rect.width).toBe(200);
    expect(rect.originX + rect.width / 2).toBe(400);
    // Zooming back out lands where it was.
    expect(zoomView(closer, 1)).toMatchObject({ x: 150, y: 0, zoom: 1 });
  });

  it('never cuts outside the picture, whatever it is given', () => {
    for (const view of [
      { ...wide, x: Number.NaN, y: 1e9, zoom: Number.POSITIVE_INFINITY },
      { ...square, zoom: 4, x: -999, y: 999 },
      centredView(240, 240, 240),
      centredView(300, 600, 200),
    ]) {
      const rect = cropRect(view);
      expect(rect.width).toBe(rect.height);
      expect(rect.originX).toBeGreaterThanOrEqual(0);
      expect(rect.originY).toBeGreaterThanOrEqual(0);
      expect(rect.originX + rect.width).toBeLessThanOrEqual(view.width);
      expect(rect.originY + rect.height).toBeLessThanOrEqual(view.height);
      expect(clampView(view).zoom).toBeLessThanOrEqual(MAX_ZOOM);
    }
  });

  it('keeps the picture for cropping again at most 1600 px on its longest side, never enlarged', () => {
    expect(fitWithin(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(600, 200, 1600)).toEqual({ width: 600, height: 200 });
  });
});
