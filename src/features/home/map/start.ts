/** Where the owner's map opens before the salon has a pin: the city of the branch's time zone, else its country. */
import type { Pin } from '../geo';

type Start = readonly [lat: number, lng: number, zoom: number];

const CITIES: Record<string, Start> = {
  'Asia/Dubai': [25.15, 55.27, 9],
  'Asia/Riyadh': [24.71, 46.67, 9],
  'Asia/Kolkata': [22.5, 79.5, 4],
  'Europe/London': [51.51, -0.12, 9],
  'Europe/Madrid': [40.42, -3.7, 9],
  'America/Sao_Paulo': [-23.55, -46.63, 9],
  'Asia/Jakarta': [-6.21, 106.85, 9],
  'America/New_York': [40.71, -74.0, 8],
  'America/Chicago': [41.88, -87.63, 8],
  'America/Denver': [39.74, -104.99, 8],
  'America/Los_Angeles': [34.05, -118.24, 8],
};
const COUNTRIES: Record<string, Start> = {
  AE: [24.4, 54.4, 6],
  SA: [24.0, 45.0, 4],
  IN: [22.5, 79.5, 4],
  GB: [54.0, -2.5, 5],
  US: [39.5, -98.5, 3],
  BR: [-14.0, -52.0, 3],
  ES: [40.2, -3.7, 5],
  ID: [-2.5, 118.0, 3],
};
const WORLD: Start = [20, 20, 1];

export function mapStart(country: string, timeZone: string): { center: Pin; zoom: number } {
  const [lat, lng, zoom] = CITIES[timeZone] ?? COUNTRIES[country] ?? WORLD;
  return { center: { lat, lng }, zoom };
}
