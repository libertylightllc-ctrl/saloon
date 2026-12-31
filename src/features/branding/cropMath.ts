/**
 * The maths of the logo's crop step (the owner's logo brief, 16 Dec 2026): a picture under a round frame, dragged and
 * zoomed; what is under the frame becomes the 512 × 512 circle picture, white where the picture does not reach.
 *
 * At zoom 1 the picture's shorter side just fills the frame (like "cover"); the owner zooms in up to 4 times, and out
 * until the whole picture sits inside the circle (the owner, 16 Dec 2026: name-only logos like a 600 × 200 one must be
 * able to show whole). `x` and `y` are how far the picture's middle sits from the frame's middle, in screen points.
 */
export const MAX_ZOOM = 4;
/** The circle picture's side, in pixels: sharp at 112 points on a 3× phone (336) with room to spare. */
export const SQUARE_SIDE = 512;
/** A whole logo in a circle keeps a little air around it: its corners sit on a circle 88% as wide (as since 15 Dec). */
const AIR = 0.88;

export interface CropView {
  /** The round frame's diameter on screen, in points. */
  frame: number;
  /** The picture's own size, in pixels. */
  width: number;
  height: number;
  zoom: number;
  x: number;
  y: number;
  /** The smallest zoom for this picture (see `centredView`). */
  min: number;
}

export interface CropRect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

/** What Save makes: this part of the picture, at this size, at this place in the white 512 × 512 square. */
export interface CropPlan {
  crop: CropRect;
  size: { width: number; height: number };
  at: { x: number; y: number };
}

/** Roughly square (between 4 : 5 and 5 : 4): such a logo fills the circle; any other shows whole (the owner, 16 Dec). */
export function roughlySquare(width: number, height: number): boolean {
  const ratio = width / Math.max(1, height);
  return ratio >= 0.8 && ratio <= 1.25;
}

/** The biggest box of a logo's shape (width ÷ height) that fits whole inside a circle, with the air around it. */
export function wholeBox(diameter: number, ratio: number): { width: number; height: number } {
  const r = ratio > 0 && Number.isFinite(ratio) ? ratio : 1;
  const height = Math.floor((diameter * AIR) / Math.sqrt(1 + r * r));
  return { width: Math.floor(height * r), height };
}

/** The zoom at which the whole picture sits inside the round frame, with the same air as a whole logo's circle. */
export function wholeZoom(width: number, height: number): number {
  const [w, h] = [Math.max(1, width), Math.max(1, height)];
  return (AIR * Math.min(w, h)) / Math.hypot(w, h);
}

export function clampZoom(zoom: number, min: number): number {
  if (!Number.isFinite(zoom)) return min;
  return Math.min(MAX_ZOOM, Math.max(min, zoom));
}

/** Screen points per picture pixel at zoom 1: the shorter side fills the frame. */
export function baseScale(frame: number, width: number, height: number): number {
  return frame / Math.max(1, Math.min(width, height));
}

/** The picture's size on screen. */
export function shownSize(view: CropView): { width: number; height: number } {
  const scale = baseScale(view.frame, view.width, view.height) * clampZoom(view.zoom, view.min);
  return { width: view.width * scale, height: view.height * scale };
}

/**
 * Keeps the picture in its place: wider than the frame, it covers the frame (its edges never come inside); narrower, it
 * stays in the middle, so zoomed out all the way the whole picture sits inside the circle. Each direction on its own.
 */
export function clampView(view: CropView): CropView {
  const zoom = clampZoom(view.zoom, view.min);
  const shown = shownSize({ ...view, zoom });
  const maxX = Math.max(0, (shown.width - view.frame) / 2);
  const maxY = Math.max(0, (shown.height - view.frame) / 2);
  // + 0 turns -0 into 0.
  const clamp = (v: number, max: number) => (Number.isFinite(v) ? Math.min(max, Math.max(-max, v)) + 0 : 0);
  return { ...view, zoom, x: clamp(view.x, maxX), y: clamp(view.y, maxY) };
}

/** Moved by a drag of (dx, dy) points from where it was. */
export function dragView(view: CropView, dx: number, dy: number): CropView {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy });
}

/** Zoomed to `zoom`, keeping the spot under the frame's middle where it is. */
export function zoomView(view: CropView, zoom: number): CropView {
  const next = clampZoom(zoom, view.min);
  const ratio = next / clampZoom(view.zoom, view.min);
  return clampView({ ...view, zoom: next, x: view.x * ratio, y: view.y * ratio });
}

/** One direction of the plan: the frame spans `span` picture pixels from `start`; the picture is `total` long. */
function along(start: number, span: number, total: number, side: number) {
  if (span <= total) {
    // The picture covers the frame this way: keep the part under it, filling the square.
    const length = Math.max(1, Math.min(total, Math.round(span)));
    return { origin: Math.min(total - length, Math.max(0, Math.round(start))), length, size: side, at: 0 };
  }
  // The picture is narrower than the frame this way: all of it, white on either side.
  const size = Math.max(1, Math.min(side, Math.round((total * side) / span)));
  return { origin: 0, length: total, size, at: Math.min(side - size, Math.max(0, Math.round((-start * side) / span))) };
}

/** What Save makes of a view: the part of the picture under the frame, and where it sits in the white square. */
export function cropPlan(view: CropView, side = SQUARE_SIDE): CropPlan {
  const v = clampView(view);
  const scale = baseScale(v.frame, v.width, v.height) * v.zoom;
  // The frame, in the picture's own pixels.
  const span = v.frame / scale;
  const left = v.width / 2 - v.x / scale - span / 2;
  const top = v.height / 2 - v.y / scale - span / 2;
  const across = along(left, span, v.width, side);
  const down = along(top, span, v.height, side);
  return {
    crop: { originX: across.origin, originY: down.origin, width: across.length, height: down.length },
    size: { width: across.size, height: down.size },
    at: { x: across.at, y: down.at },
  };
}

/**
 * Where a crop starts, centred: a roughly square picture fills the frame, any other shows whole (as its circle does
 * before it is cropped). `pad` false where white cannot be added around the picture (see `CAN_PAD`): the picture then
 * always covers the frame.
 */
export function centredView(frame: number, width: number, height: number, pad = true): CropView {
  const [w, h] = [Math.max(1, width), Math.max(1, height)];
  const min = pad ? wholeZoom(w, h) : 1;
  return { frame, width: w, height: h, zoom: pad && !roughlySquare(w, h) ? min : 1, x: 0, y: 0, min };
}

/** The size a picture is kept at so it can be cropped again later: its longest side at most `max`. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(1, width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
