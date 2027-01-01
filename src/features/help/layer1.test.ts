/** Layer 1 of the help function (supabase/functions/support-assistant/layer1.ts): answers without AI. */
import { askedWords, scoreDocs } from '../../../supabase/functions/_shared/helpSearch';
import { hasSetupLines, SETUP_CHECKS } from '../../../supabase/functions/_shared/setupChecks';
import { HELP_PACK } from '../../../supabase/functions/support-assistant/helpPack';
import {
  articleReply,
  findAnswer,
  languageOf,
  mask,
  questionReply,
  questionsForAi,
  type Lang,
  type Saved,
} from '../../../supabase/functions/support-assistant/layer1';
import { HELP_QUESTIONS } from './questions';

const find = (q: string, lang: Lang, saved: Saved[] = []) =>
  findAnswer(HELP_PACK, q, lang, saved, scoreDocs, askedWords);

test('the test questions: the language is right, and an article answering alone is the right one', () => {
  let alone = 0;
  const wrong: string[] = [];
  for (const [lang, qs] of Object.entries(HELP_QUESTIONS)) {
    for (const q of qs) {
      expect([q.q, languageOf(q.q, lang)]).toEqual([q.q, lang]);
      const f = find(q.q, lang as Lang);
      if (f.layer !== 'article') continue;
      alone++;
      if (HELP_PACK.articles[f.index]!.id !== q.id) wrong.push(q.q);
    }
  }
  expect(alone).toBeGreaterThanOrEqual(140);
  expect(wrong).toEqual([]);
});

test('the language they write in wins over the app language', () => {
  expect(languageOf('How do I add a service?', 'ar')).toBe('en');
  expect(languageOf('كيف أضيف خدمة', 'en')).toBe('ar');
  expect(languageOf('سروس کیسے شامل کریں', 'en')).toBe('ur');
  expect(languageOf('सर्विस कैसे जोड़ें', 'en')).toBe('hi');
  expect(languageOf('¿Cómo agrego un servicio?', 'en')).toBe('es');
  expect(languageOf('Comment ajouter un service ?', 'en')).toBe('fr');
  expect(languageOf('sales report', 'pt')).toBe('pt');
  expect(languageOf('límites de peso para tamaños de perro', 'es')).toBe('es');
  expect(languageOf('¿qué hago?', 'en')).toBe('es');
});

test('"not yet" questions get the honest answer, not a near article', () => {
  const f = find('can saloqo send sms reminders', 'en');
  expect(f.layer).toBe('not_yet');
  if (f.layer === 'not_yet') expect(HELP_PACK.notYet[f.index]).toBe('sms_reminders');
});

test('a saved answer in their language wins when all its words are in the question', () => {
  const saved: Saved = {
    id: 's1',
    body: 'Hi {name}',
    language: 'en',
    article_id: null,
    phrases: ['refund policy'],
  };
  expect(find('what is your refund policy please', 'en', [saved]).layer).toBe('saved');
  expect(find('what is your refund policy please', 'fr', [saved]).layer).not.toBe('saved');
  expect(find('refund a sale', 'en', [saved]).layer).not.toBe('saved');
});

test('an article as a chat answer says who can do it when their login cannot', () => {
  const i = HELP_PACK.articles.findIndex((a) => a.id === 'payroll');
  expect(articleReply(HELP_PACK, 'en', i, 'staff')).toContain("Your login can't do this");
  expect(articleReply(HELP_PACK, 'en', i, 'owner')).not.toContain("Your login can't do this");
});

test('personal details are masked before anything goes to an AI', () => {
  expect(mask('call me on +971 50 123 4567 or a@b.com, customer C-1042')).toBe(
    'call me on [number] or [email], customer [customer]',
  );
});

test('an article answer adds what is not set up yet in their salon (Part 5), in the question’s language', () => {
  const i = HELP_PACK.articles.findIndex((a) => a.id === 'booking-page');
  const en = articleReply(HELP_PACK, 'en', i, 'owner', ['booking_off']);
  expect(en).toContain(`${HELP_PACK.langs.en!.inSalon}:`);
  expect(en).toContain(`• ${HELP_PACK.langs.en!.checks.booking_off}`);
  expect(articleReply(HELP_PACK, 'en', i, 'owner', [])).not.toContain(HELP_PACK.langs.en!.inSalon);
  const ar = articleReply(HELP_PACK, 'ar', i, 'owner', ['booking_off']);
  expect(ar).toContain(HELP_PACK.langs.ar!.checks.booking_off);
  for (const lang of Object.keys(HELP_PACK.langs))
    expect(Object.keys(HELP_PACK.langs[lang]!.checks).sort()).toEqual([...SETUP_CHECKS].sort());
});

test('the chat knows an answer with In Your Salon in every language, and only that one', () => {
  for (const lang of Object.keys(HELP_PACK.langs) as Lang[])
    HELP_PACK.articles.forEach((a, i) => {
      expect([lang, a.id, hasSetupLines(articleReply(HELP_PACK, lang, i, 'staff'))]).toEqual([
        lang,
        a.id,
        false,
      ]);
      expect(hasSetupLines(articleReply(HELP_PACK, lang, i, 'owner', ['booking_off']))).toBe(true);
      expect(
        hasSetupLines(
          articleReply(HELP_PACK, lang, i, 'staff', ['booking_off', 'tax_unconfirmed']),
        ),
      ).toBe(true);
    });
});

/** The short ways to ask (owner, 22 Dec): the article answers, not the AI. */
const SHORT: Record<Lang, [sellPackage: string[], sellMembership: string[]]> = {
  en: [
    ['How do I sell a package?', 'sell package', 'Can I sell packages?'],
    ['How do I sell a membership?', 'sell membership', 'selling memberships'],
  ],
  ar: [
    ['كيف أبيع باقة؟', 'بيع باقة', 'كيف أبيع الباقات؟'],
    ['كيف أبيع عضوية؟', 'بيع عضوية', 'كيف أبيع العضوية؟'],
  ],
  hi: [
    ['पैकेज कैसे बेचें?', 'मैं पैकेज कैसे बेचूँ?', 'package kaise beche'],
    ['मेंबरशिप कैसे बेचें?', 'मैं मेंबरशिप कैसे बेचूँ?', 'membership kaise beche'],
  ],
  ur: [
    ['پیکج کیسے بیچیں؟', 'میں پیکج کیسے بیچوں؟', 'package kaise bechein'],
    ['ممبرشپ کیسے بیچیں؟', 'میں ممبرشپ کیسے بیچوں؟', 'membership kaise bechein'],
  ],
  es: [
    ['¿Cómo vendo un paquete?', '¿Cómo vender paquetes?'],
    ['¿Cómo vendo una membresía?', '¿Cómo vender una membresía?'],
  ],
  fr: [
    ['Comment vendre un forfait ?', 'Comment je vends un forfait ?'],
    ['Comment vendre un abonnement ?', 'Comment vendre des abonnements ?'],
  ],
  pt: [
    ['Como vendo um pacote?', 'Como vender pacotes?'],
    ['Como vendo uma assinatura?', 'Como vender uma assinatura?'],
  ],
};
test.each(Object.entries(SHORT))('short package and membership questions, %s', (lang, asked) => {
  const got = asked.map((qs) =>
    qs.map((q) => {
      const f = find(q, lang as Lang);
      return [q, f.layer === 'article' ? HELP_PACK.articles[f.index]!.id : f.layer];
    }),
  );
  expect(got).toEqual([
    asked[0].map((q) => [q, 'sell-package']),
    asked[1].map((q) => [q, 'sell-membership']),
  ]);
});

test('one word alone, or a phrase two articles share, is not an exact match', () => {
  expect(find('bundle', 'en').layer).toBeNull();
  expect(find('package', 'en').layer).toBeNull();
});

/** The common questions under the articles (owner, 1 Jan 2027): the same question gets its own answer, without AI. */
test('a common question gets its own answer, in every language', () => {
  for (const lang of Object.keys(HELP_PACK.langs) as Lang[]) {
    const index = HELP_PACK.articles.findIndex((a) => a.id === 'plan-billing');
    const at = 0;
    const [q, a] = HELP_PACK.langs[lang]!.articles[index]!.q[at]!;
    expect([lang, find(q, lang)]).toEqual([lang, { layer: 'question', index, at }]);
    expect(questionReply(HELP_PACK, lang, { index, at }, 'owner')).toBe(`${q}\n${a}`);
    expect(questionReply(HELP_PACK, lang, { index, at }, 'staff')).toContain(
      HELP_PACK.langs[lang]!.notYou.split('{{roles}}')[0]!,
    );
  }
});

test.each([
  ['en', 'How do I renew my plan?'],
  ['ar', 'كيف أجدد خطتي؟'],
  ['hi', 'मैं अपना प्लान रिन्यू कैसे करूँ?'],
  ['ur', 'پلان کی تجدید کیسے کریں؟'],
  ['es', '¿Cómo renuevo mi plan?'],
  ['fr', 'Comment renouveler ma formule ?'],
  ['pt', 'Como renovo meu plano?'],
] as [Lang, string][])('how to renew the plan, %s', (lang, q) => {
  const f = find(q, lang);
  const top = f.layer === 'article' ? [f.index] : f.layer === null ? f.top : [];
  expect(top.map((i) => HELP_PACK.articles[i]!.id)).toContain('plan-billing');
});

test('the AI gets at most 3 articles and 3 common questions, and the article whose question fits best', () => {
  const q = 'Why did the stock not go up?';
  const f = find(q, 'en');
  const got = questionsForAi(
    HELP_PACK,
    'en',
    f.layer === null ? f.top : [],
    q,
    scoreDocs,
    askedWords,
  );
  expect(got.articles.length).toBeLessThanOrEqual(3);
  expect(got.articles.map((i) => HELP_PACK.articles[i]!.id)).toContain('deliveries');
  expect(got.text.split('\n').length).toBeLessThanOrEqual(3);
  expect(got.text).toContain("Why didn't the stock go up?");
});

test('no common question for the assistant names an amount of money or a country', () => {
  const names = new Intl.DisplayNames(['en'], { type: 'region' });
  const codes =
    'AE SA QA OM KW BH EG JO LB IN PK BD LK NP PH US CA MX BR PT ES FR GB IE DE IT NL BE CH AT AU NZ ZA NG KE MA DZ TN TR AR CL CO PE'.split(
      ' ',
    );
  const country = new RegExp(
    `\\b(${[...codes.map((c) => names.of(c)!), 'UAE', 'Dubai', 'the US', 'UK'].join('|')})\\b`,
  );
  for (const a of HELP_PACK.langs.en!.articles)
    for (const [q, answer] of a.q) {
      expect(`${q} ${answer}`).not.toMatch(country);
      expect(`${q} ${answer}`).not.toMatch(/(USD|AED|\$|€|£)\s?\d|\d\s?(USD|AED|dollars)/);
    }
});
