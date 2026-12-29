// A name a stranger typed (a salon, a person), made plain before it goes into an email (owner's question, 30 Dec 2026). Code in it
// is escaped by emailLayout.ts anyway; here a web or email address in it stops being one, so that neither our email nor the mail app
// draws a link: "https://a.example/x" reads "a. example/x". Line breaks and signs nobody sees (they could turn the text around or
// start a new paragraph) become a space. No imports, so the app's tests can check it too.

const LONGEST = 80;

export function plainName(name: string | null | undefined): string {
  const one = (name ?? '')
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u2028\u2029\u202a-\u202e\u2060-\u206f\ufeff\u200b\u200e\u200f]+/g, ' ')
    // "https://", "//" and "mailto:" at the start of an address.
    .replace(/\b[a-z][a-z0-9+.-]*:\/*(?=\S*[.。．｡@])/gi, '')
    .replace(/\/{2,}/g, '/')
    // A dot (also the ones of other scripts) with a letter or number right after it: "a.example" becomes "a. example".
    .replace(/([^\s.。．｡])([.。．｡]+)(?=[\p{L}\p{N}])/gu, '$1$2 ')
    .replace(/\s+/g, ' ')
    .trim();
  const signs = Array.from(one);
  return signs.length > LONGEST ? `${signs.slice(0, LONGEST - 1).join('').trimEnd()}…` : one;
}
