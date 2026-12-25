/** A heading as it is compared: no accents, no vowel marks, small letters, single spaces. */
export const simple = (h: string) =>
  h.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').toLowerCase().replace(/[_\-./()*:#]+/g, ' ').replace(/\s+/g, ' ').trim();
