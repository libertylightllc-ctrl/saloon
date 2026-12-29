export const FIRST_TILES = 6;

/** The first six choices; one chosen further down takes the last place, so what is chosen is always seen. */
export function firstTiles<T extends { key: string }>(items: readonly T[], chosen: string | null): readonly T[] {
  const first = items.slice(0, FIRST_TILES);
  const at = items.findIndex((x) => x.key === chosen);
  return at < FIRST_TILES ? first : [...first.slice(0, FIRST_TILES - 1), items[at]!];
}
