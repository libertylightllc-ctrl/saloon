/**
 * What a pet is, in one place (Release 6): kinds, sizes and coats, weights in the salon's unit, and what is wrong with
 * its vaccinations on a day. The database works these out too (pet_size_for, pet_vaccination_state); the app shows the
 * same answer while someone is still typing.
 */
import type { Tables } from '@/lib/database.types';
import type { BusinessDate } from '@/lib/dates';

export const KINDS = ['dog', 'cat', 'other'] as const;
export type Kind = (typeof KINDS)[number];
export const SIZES = ['small', 'medium', 'large', 'giant'] as const;
export type Size = (typeof SIZES)[number];
export const COATS = ['short', 'long', 'curly', 'double'] as const;
export type Coat = (typeof COATS)[number];

/** Warnings and vaccinations offered to tap; anything else can be typed. The warnings are saved as these keys. */
export const COMMON_WARNINGS = ['bites', 'nervous', 'noDryer', 'elderly', 'skin'] as const;
export const COMMON_VACCINATIONS: Record<Kind, readonly string[]> = {
  dog: ['Rabies', 'DHPP', 'Bordetella'],
  cat: ['Rabies', 'FVRCP'],
  other: ['Rabies'],
};
export const COMMON_BREEDS: Record<Kind, readonly string[]> = {
  dog: ['Poodle', 'Shih Tzu', 'Pomeranian', 'Golden Retriever', 'Husky'],
  cat: ['Persian', 'Maine Coon', 'British Shorthair', 'Ragdoll'],
  other: [],
};

export type PetSettings = Pick<
  Tables<'pet_settings'>,
  'small_max_g' | 'medium_max_g' | 'large_max_g' | 'vaccination_block' | 'required_dog' | 'required_cat' | 'vaccinations_chosen' | 'rebook_days'
> & { weight_unit: 'kg' | 'lb' };

/** What the database uses until the owner changes something. */
export const DEFAULT_PET_SETTINGS: PetSettings = {
  small_max_g: 10_000,
  medium_max_g: 25_000,
  large_max_g: 40_000,
  weight_unit: 'kg',
  vaccination_block: false,
  required_dog: [...COMMON_VACCINATIONS.dog],
  required_cat: [...COMMON_VACCINATIONS.cat],
  vaccinations_chosen: false,
  // Release 6B: how long after a visit a pet is due again (six weeks).
  rebook_days: 42,
};

/** The usual vaccinations count until the owner has chosen; an empty list never chosen is not "nothing required". */
export const settingsInUse = (saved: PetSettings | null): PetSettings =>
  !saved
    ? DEFAULT_PET_SETTINGS
    : saved.vaccinations_chosen || saved.required_dog.length || saved.required_cat.length
      ? saved
      : { ...saved, required_dog: DEFAULT_PET_SETTINGS.required_dog, required_cat: DEFAULT_PET_SETTINGS.required_cat };

/** A dog's size by its weight ("up to 10 kg" includes 10 kg). */
export function sizeFor(grams: number | null, s: PetSettings): Size | null {
  if (grams === null) return null;
  if (grams <= s.small_max_g) return 'small';
  if (grams <= s.medium_max_g) return 'medium';
  return grams <= s.large_max_g ? 'large' : 'giant';
}

/** Each size heavier than the one before, from half a kilo to 200 kg (save_pet_settings checks the same). */
export const limitsOk = (s: PetSettings) =>
  s.small_max_g >= 500 && s.small_max_g < s.medium_max_g && s.medium_max_g < s.large_max_g && s.large_max_g <= 200_000;

const GRAMS = { kg: 1000, lb: 453.59237 } as const;

/** Typed weight → grams; null when empty, undefined when it is not a weight the database takes (1 g to 200 kg). */
export function gramsOf(text: string, unit: 'kg' | 'lb'): number | null | undefined {
  const clean = text.trim().replace(',', '.');
  if (!clean) return null;
  if (!/^\d{1,3}(\.\d{0,3})?$/.test(clean)) return undefined;
  const grams = Math.round(Number(clean) * GRAMS[unit]);
  return grams >= 1 && grams <= 200_000 ? grams : undefined;
}

/** Grams in the salon's unit, with one decimal at most ("7.5"). */
export function weightIn(grams: number, unit: 'kg' | 'lb'): string {
  return String(Math.round((grams / GRAMS[unit]) * 10) / 10);
}

export interface Vaccination {
  id: string;
  name: string;
  given_on: string | null;
  expires_on: string;
  /** Read with a visit: one taken away by mistake no longer counts. */
  removed_at?: string | null;
}

export interface VaccinationState {
  /** Required ones never given. */
  missing: string[];
  /** The newest date has passed. The last day itself is still good. */
  expired: string[];
  /** Check-in stops until a manager lets the pet in. */
  stop: boolean;
}

export function vaccinationState(
  pet: { kind: Kind; vaccinations: readonly Vaccination[] },
  settings: PetSettings,
  on: BusinessDate,
): VaccinationState {
  const newest = new Map<string, { name: string; until: string }>();
  for (const v of pet.vaccinations) {
    if (v.removed_at) continue;
    const key = v.name.trim().toLowerCase();
    const had = newest.get(key);
    if (!had || had.until < v.expires_on) newest.set(key, { name: v.name, until: v.expires_on });
  }
  const required = pet.kind === 'dog' ? settings.required_dog : pet.kind === 'cat' ? settings.required_cat : [];
  const missing = required.filter((n) => !newest.has(n.trim().toLowerCase()));
  const expired = [...newest.values()].filter((v) => v.until < on).map((v) => v.name);
  const late = required.some((n) => (newest.get(n.trim().toLowerCase())?.until ?? '') < on);
  return { missing: [...missing].sort(), expired: expired.sort(), stop: settings.vaccination_block && late };
}
