const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
    .toLocaleLowerCase();

/** The rows whose name holds every word typed, in any order, without accents or vowel marks; null while nothing is typed. */
export function findByWords<R>(typed: string, rows: readonly R[], nameOf: (row: R) => string): R[] | null {
  const words = plain(typed).split(/\s+/).filter(Boolean);
  if (words.length === 0) return null;
  return rows.filter((r) => {
    const name = plain(nameOf(r));
    return words.every((w) => name.includes(w));
  });
}
