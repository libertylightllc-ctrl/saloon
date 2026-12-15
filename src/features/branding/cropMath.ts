/**
 * The maths of the logo's crop step (Arafath's logo brief, 16 Dec 2026): a picture under a round frame, dragged and
 * zoomed, always covering the frame; what is under the frame becomes the 512 × 512 circle picture.
 *
 * At zoom 1 the picture's shorter side just fills the frame (like "cover"); the owner zooms in up to 4 times. `x` and
 * `y` are how far the picture's middle sits from the frame's middle, in screen points.
 */
export const MIN_ZOOM = 1;
export const MAX_ZOOM = 4;
/** The circle picture's side, in pixels: sharp at 112 points on a 3× phone (336) with room to spare. */
export const SQUARE_SIDE = 512;

export interface CropView {
  /** The round frame's diameter on screen, in points. */
  frame: number;
  /** The picture's own size, in pixels. */
  width: number;
  height: number;
  zoom: number;
  x: number;
  y: number;
}

export interface CropRect {
  originX: number;
  originY: number;
  width: number;
  height: number;
}

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return MIN_ZOOM;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** Screen points per picture pixel at zoom 1: the shorter side fills the frame. */
export function baseScale(frame: number, width: number, height: number): number {
  return frame / Math.max(1, Math.min(width, height));
}

/** The picture's size on screen. */
export function shownSize(view: CropView): { width: number; height: number } {
  const scale = baseScale(view.frame, view.width, view.height) * clampZoom(view.zoom);
  return { width: view.width * scale, height: view.height * scale };
}

/** Keeps the picture covering the frame: its edges never come inside the frame. */
export function clampView(view: CropView): CropView {
  const zoom = clampZoom(view.zoom);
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
  const next = clampZoom(zoom);
  const ratio = next / clampZoom(view.zoom);
  return clampView({ ...view, zoom: next, x: view.x * ratio, y: view.y * ratio });
}

/** The part of the picture under the frame, in the picture's own pixels (a square, inside the picture). */
export function cropRect(view: CropView): CropRect {
  const v = clampView(view);
  const scale = baseScale(v.frame, v.width, v.height) * v.zoom;
  const side = Math.min(v.width, v.height, Math.round(v.frame / scale));
  const left = (v.width * scale) / 2 - v.x - v.frame / 2;
  const top = (v.height * scale) / 2 - v.y - v.frame / 2;
  const fit = (start: number, size: number) => Math.min(size - side, Math.max(0, Math.round(start / scale)));
  return { originX: fit(left, v.width), originY: fit(top, v.height), width: side, height: side };
}

/** Where a crop starts: centred, not zoomed (existing logos too). */
export function centredView(frame: number, width: number, height: number): CropView {
  return { frame, width: Math.max(1, width), height: Math.max(1, height), zoom: MIN_ZOOM, x: 0, y: 0 };
}

/** The size a picture is kept at so it can be cropped again later: its longest side at most `max`. */
export function fitWithin(width: number, height: number, max: number): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(1, width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}
