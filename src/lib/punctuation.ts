/**
 * French puts a non-breaking space before : ; ? and ! (the owner, 15 Dec 2026), so a line never starts with one. The
 * texts carry it themselves (src/locales/fr.json, checked by punctuation.test.ts); this is for a label and its value
 * joined in code, such as a receipt's "Pourboires : USD 10.00".
 */
export const NBSP = ' ';

/** Whether a language spaces its : ; ? ! (French). */
export function spacesPunctuation(language: string | null | undefined): boolean {
  return (language ?? '').toLowerCase().startsWith('fr');
}

/** "Tips: USD 10.00"; in French "Pourboires : USD 10.00" with the space before the colon kept on its line. */
export function labelled(label: string, value: string, language: string | null | undefined): string {
  return `${label}${spacesPunctuation(language) ? NBSP : ''}: ${value}`;
}
