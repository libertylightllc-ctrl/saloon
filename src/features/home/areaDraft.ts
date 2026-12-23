/** An area as the form holds it, and what still stops it from being saved. Pure; tested. */
import type { Area, AreaInput } from './api';
import { METRES_IN_MILE, type FeeKind } from './geo';

export interface AreaDraft {
  id?: string;
  name: string;
  shape: 'radius' | 'drawn';
  /** The circle's size as typed, in km or miles. */
  radius: string;
  points: [number, number][];
  fee_kind: FeeKind;
  fee_minor: number | null;
  min_order_minor: number | null;
  active: boolean;
}

const unitM = (miles: boolean) => (miles ? METRES_IN_MILE : 1000);

export const newArea = (miles: boolean): AreaDraft => ({
  name: '',
  shape: 'radius',
  radius: miles ? '6' : '10',
  points: [],
  fee_kind: 'fixed',
  fee_minor: null,
  min_order_minor: null,
  active: true,
});

export const draftOf = (area: Area, miles: boolean): AreaDraft => ({
  id: area.id,
  name: area.name,
  shape: area.shape,
  radius: area.radius_m ? String(Math.round((area.radius_m * 10) / unitM(miles)) / 10) : '',
  points: area.points ?? [],
  fee_kind: area.fee_kind,
  fee_minor: Number(area.fee_minor),
  min_order_minor: Number(area.min_order_minor) || null,
  active: area.active,
});

/** "10" or "7.5" (also "7,5") in metres; null when it is not a size an area can have (100 m to 200 km). */
export function radiusMetres(text: string, miles: boolean): number | null {
  if (!/^\d{1,3}([.,]\d)?$/.test(text.trim())) return null;
  const metres = Math.round(Number(text.trim().replace(',', '.')) * unitM(miles));
  return metres >= 100 && metres <= 200_000 ? metres : null;
}

export const drawnShape = (d: AreaDraft, miles: boolean) =>
  d.shape === 'radius'
    ? { shape: 'radius', radius_m: radiusMetres(d.radius, miles), points: null }
    : { shape: 'drawn', radius_m: null, points: d.points };

/** What to save, or null while something is missing. */
export function areaInput(d: AreaDraft, miles: boolean): AreaInput | null {
  const radius = radiusMetres(d.radius, miles);
  if (!d.name.trim() || d.fee_minor === null || d.fee_minor < 0) return null;
  if (d.shape === 'radius' ? radius === null : d.points.length < 3) return null;
  return {
    ...(d.id ? { id: d.id } : {}),
    name: d.name.trim(),
    shape: d.shape,
    radius_m: d.shape === 'radius' ? radius : null,
    points: d.shape === 'drawn' ? d.points : null,
    fee_kind: d.fee_kind,
    fee_minor: d.fee_minor,
    min_order_minor: d.min_order_minor ?? 0,
    active: d.active,
  };
}
