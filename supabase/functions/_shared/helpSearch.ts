/**
 * Help search without AI (Help A to Z): one copy for the app (src/features/help/find.ts) and the help function
 * (support-assistant), so both find the same article for the same question. No imports: Deno and the app both read it.
 */
/** Letters as people type them: no case or accents, Arabic and Urdu spellings of the same letter made one, no
 *  Arabic vowel marks. Hindi vowel signs stay (they are part of the word). */
export const fold = (s: string) =>
  s
    .toLocaleLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/[ىيئ]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[ةہۀھ]/g, 'ه')
    .replace(/ۓ/g, 'ے');
export const tokens = (s: string) =>
  fold(s)
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((w) => w.length > 1);
/** A word and, for Arabic, the word without "the" (and "and the", "with the", "for the"): "الباقة" is found by "باقة". */
export const variants = (w: string) => {
  const bare = w.replace(/^(?:وال|بال|فال|كال|کال|لل|ال)(?=.{3})/, '');
  return bare === w ? [w] : [w, bare];
};
export const words = (s: string) => tokens(s).flatMap(variants);

/** Small words that say nothing about the task, in the app's 7 languages. */
export const STOP = new Set(
  [
    'how do can the to my an in of for and is it what why where on with me we our your you there does',
    'cómo como que el la los las un una de del en mi mis por para con se es qué por qué puedo hago hacer',
    'comment que le la les un une de du des en mon ma mes pour avec est je puis faire pourquoi où',
    'o a os as um uma de do da dos das em na pra pro pros meu minha por para com é eu posso fazer porque onde',
    'كيف ما ماذا لماذا اين أين في من على الى إلى عن هل انا أنا لي مع هذا هذه',
    'کیسے کیا کیوں کہاں میں میرے میری کو کا کی کے سے پر ہے ہیں اور یہ وہ کریں کرتے کروں',
    'कैसे क्या क्यों कहाँ कहां में मेरे मेरी को का की के से पर है हैं और यह वह करें करूं करूँ मैं',
    'kaise kya kyun kahan mein mera meri ko ka ki ke se par hai hain aur karein karun',
    // The app's own name says nothing about the task.
    'saloqo',
  ]
    .join(' ')
    .split(' ')
    .flatMap(words),
);

/** Whether two words are the same but for one slip of the finger (two in long words). */
export function near(a: string, b: string): boolean {
  if (a.length < 5 || b.length < 5) return false;
  const max = Math.min(a.length, b.length) >= 9 ? 2 : 1;
  if (Math.abs(a.length - b.length) > max) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j]! + 1, row[j - 1]! + 1, prev[j - 1]! + cost);
      best = Math.min(best, row[j]!);
    }
    if (best > max) return false;
    prev = row;
  }
  return prev[b.length]! <= max;
}

/** One thing to search: its strong words (title, search words) and weak words (short answer, steps). */
export interface SearchDoc {
  strong: string;
  weak: string;
}

/** The question's words that say something, each with its forms (Arabic without "the"). */
export function askedWords(query: string): string[][] {
  return [...new Set(tokens(query))]
    .map(variants)
    .filter((forms) => !forms.some((w) => STOP.has(w)));
}

/**
 * Each document's score for the question: 3 for a word in its title or search words, 2 for that word with a slip, 1
 * for a word in its text. Each word of the question counts once, whichever of its forms matches.
 */
export function scoreDocs(docs: readonly SearchDoc[], query: string): number[] {
  const asked = askedWords(query);
  if (!asked.length) return docs.map(() => 0);
  return docs.map((d) => {
    const strong = new Set(words(d.strong));
    const weak = new Set(words(d.weak));
    const exact = (w: string, set: Set<string>) =>
      set.has(w) || (w.length > 3 && [...set].some((x) => x.startsWith(w)));
    const slip = (w: string, set: Set<string>) => [...set].some((x) => near(w, x));
    const points = (w: string) =>
      exact(w, strong) ? 3 : slip(w, strong) ? 2 : exact(w, weak) || slip(w, weak) ? 1 : 0;
    return asked.reduce((n, forms) => n + Math.max(...forms.map(points)), 0);
  });
}
