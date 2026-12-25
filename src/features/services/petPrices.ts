/** Prices and times by a pet's size, and a coat's extra (Release 6), as the service form keeps them while typing. */
import { COATS, SIZES, type Coat, type Size } from '@/features/pets/petRules';

export interface PetPrices {
  /** The price and minutes at the salon, and at home when they differ (Release 6B). */
  sizes: Record<Size, Record<'price_minor' | 'duration_min' | 'home_price_minor' | 'home_duration_min', number | null>>;
  coats: Record<Coat, { extra_minor: number | null; extra_min: number | null }>;
}

export interface PetPriceRows {
  size_prices: { size: string; price_minor: number; duration_min: number; home_price_minor?: number | null; home_duration_min?: number | null }[];
  coat_extras: { coat: string; extra_minor: number; extra_min: number }[];
}

const each = <K extends string, V>(all: readonly K[], make: (key: K) => V) =>
  Object.fromEntries(all.map((key) => [key, make(key)])) as Record<K, V>;

export function petPricesOf(service: PetPriceRows | undefined): PetPrices {
  return {
    sizes: each(SIZES, (size) => {
      const row = service?.size_prices.find((r) => r.size === size);
      return {
        price_minor: row?.price_minor ?? null,
        duration_min: row?.duration_min ?? null,
        home_price_minor: row?.home_price_minor ?? null,
        home_duration_min: row?.home_duration_min ?? null,
      };
    }),
    coats: each(COATS, (coat) => {
      const row = service?.coat_extras.find((r) => r.coat === coat);
      return { extra_minor: row?.extra_minor || null, extra_min: row?.extra_min || null };
    }),
  };
}

/** The least a service costs, and whether some pets cost more ("From AED 80.00"). A size without its own price costs the usual one. */
export function lowestPrice(s: { price_minor: number } & PetPriceRows): { price: number; from: boolean } {
  if (!s.size_prices.length && !s.coat_extras.length) return { price: s.price_minor, from: false };
  const prices = SIZES.map((size) => s.size_prices.find((r) => r.size === size)?.price_minor ?? s.price_minor);
  const price = Math.min(...prices);
  return { price, from: prices.some((p) => p > price) || s.coat_extras.some((c) => c.extra_minor > 0) };
}

/** Sizes without a price or without minutes though something was filled in: the database keeps a size only with both. */
export const halfFilled = (v: PetPrices): Size[] =>
  SIZES.filter((s) => {
    const { price_minor, duration_min, home_price_minor, home_duration_min } = v.sizes[s];
    const given = [price_minor, duration_min, home_price_minor, home_duration_min].some((x) => x !== null);
    return given && (price_minor === null || duration_min === null);
  });

/** What save_size_prices takes: the whole list, so a size left empty goes back to the usual price. */
export function petPricesInput(v: PetPrices) {
  return {
    sizes: SIZES.filter((s) => v.sizes[s].price_minor !== null && v.sizes[s].duration_min !== null).map((size) => ({ size, ...v.sizes[size] })),
    coats: COATS.filter((c) => v.coats[c].extra_minor || v.coats[c].extra_min).map((coat) => ({
      coat,
      extra_minor: v.coats[coat].extra_minor ?? 0,
      extra_min: v.coats[coat].extra_min ?? 0,
    })),
  };
}
