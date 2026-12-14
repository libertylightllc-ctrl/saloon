import { getTimezoneOffset } from 'date-fns-tz';
import type { TFunction } from 'i18next';

import list from './zoneList.json';

/**
 * Time zones as people read them (Batch 2, item 11, approved 14 Dec 2026): the city in the person's language and the
 * time difference, "Los Angeles (GMT−8)", never a code like "America/Los_Angeles". The names come from Unicode CLDR
 * (scripts/zone-names.mjs) and live in the translation files ("zoneCities"); a salon still saves the code.
 */
export const ZONES: readonly string[] = list.zones;
const ALIASES: Readonly<Record<string, string>> = list.aliases;

/** Today's name for a time zone some phones still report by an older one ("Asia/Calcutta" → "Asia/Kolkata"). */
export function currentZone(zone: string): string {
  return ALIASES[zone] ?? zone;
}

function citiesOf(t: TFunction): Readonly<Record<string, string>> {
  const cities: unknown = t('zoneCities', { returnObjects: true });
  return cities && typeof cities === 'object' ? (cities as Record<string, string>) : {};
}

/** The city of a time zone in the person's language; a time zone the list lacks shows its last part ("New York"). */
export function zoneCity(zone: string, t: TFunction): string {
  const id = currentZone(zone);
  if (id === 'UTC') return t('zoneGmt', { offset: '' }).trim();
  return citiesOf(t)[id] ?? id.split('/').pop()!.replace(/_/g, ' ');
}

/** The time difference from GMT at `at`: "+4", "−8", "+5:30", "" for none; null for a zone the phone does not know. */
export function zoneOffset(zone: string, at: Date = new Date()): string | null {
  const ms = getTimezoneOffset(currentZone(zone), at);
  if (Number.isNaN(ms)) return null;
  const minutes = Math.round(ms / 60_000);
  if (minutes === 0) return '';
  const whole = Math.abs(minutes);
  const rest = whole % 60;
  return `${minutes < 0 ? '−' : '+'}${Math.floor(whole / 60)}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`;
}

/** "Los Angeles (GMT−8)"; just the city when the phone cannot say the difference. */
export function zoneLabel(zone: string, t: TFunction, at?: Date): string {
  const city = zoneCity(zone, t);
  const offset = zoneOffset(zone, at);
  if (offset === null || currentZone(zone) === 'UTC') return city;
  return `${city} (${t('zoneGmt', { offset })})`;
}

/** Letters only, without accents or case, so "sao" finds "São Paulo". */
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase()
    .replace(/[_/-]/g, ' ');

/**
 * Time zones whose city (in the person's language or in English) or code matches what was typed, best first: names
 * that start with it, then names that contain it. At most `limit`.
 */
export function searchZones(query: string, t: TFunction, english: TFunction, limit = 8): string[] {
  const q = plain(query.trim());
  if (!q) return [];
  const own = citiesOf(t);
  const en = citiesOf(english);
  const starts: string[] = [];
  const contains: string[] = [];
  for (const zone of ZONES) {
    const words = [own[zone], en[zone], zone].filter(Boolean).map((w) => plain(w!));
    if (words.some((w) => w.startsWith(q) || w.split(' ').some((part) => part.startsWith(q)))) starts.push(zone);
    else if (words.some((w) => w.includes(q))) contains.push(zone);
  }
  return [...starts, ...contains].slice(0, limit);
}
