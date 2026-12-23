/** What the map draws, in the format MapLibre reads (GeoJSON): the areas, and the one being drawn. */
import { circlePoints, type AreaShape, type Pin } from '../geo';

type Point = [number, number];

/** An area's outline as [lng, lat], closed; null when it can't be drawn (a circle without the salon's pin). */
export function outline(area: AreaShape, salon: Pin | null | undefined): Point[] | null {
  if (area.shape === 'radius')
    return salon && area.radius_m ? circlePoints(salon, area.radius_m) : null;
  const points = (area.points ?? []).map(([lat, lng]): Point => [lng, lat]);
  return points.length > 2 ? [...points, points[0]!] : null;
}

const collection = (features: unknown[]) => ({ type: 'FeatureCollection', features });
const feature = (type: string, coordinates: unknown) => ({
  type: 'Feature',
  properties: {},
  geometry: { type, coordinates },
});

export const areasData = (areas: AreaShape[], salon: Pin | null | undefined) =>
  collection(
    areas
      .map((a) => outline(a, salon))
      .filter((o) => o !== null)
      .map((o) => feature('Polygon', [o])),
  );

/** The shape being drawn: its corners, the line between them, and the area once there are three. */
export function drawingData(points: [number, number][]) {
  const at = points.map(([lat, lng]): Point => [lng, lat]);
  return collection([
    ...at.map((p) => feature('Point', p)),
    ...(at.length === 2 ? [feature('LineString', at)] : []),
    ...(at.length > 2 ? [feature('Polygon', [[...at, at[0]]])] : []),
  ]);
}

/** The smallest box around everything shown: [[west, south], [east, north]]. */
export function boundsOf(points: Point[]): [Point, Point] | null {
  if (points.length < 2) return null;
  const lng = points.map((p) => p[0]);
  const lat = points.map((p) => p[1]);
  return [
    [Math.min(...lng), Math.min(...lat)],
    [Math.max(...lng), Math.max(...lat)],
  ];
}
