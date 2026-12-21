/** Layer 1 of the help function (supabase/functions/support-assistant/layer1.ts): answers without AI. */
import { askedWords, scoreDocs } from '../../../supabase/functions/_shared/helpSearch';
import { HELP_PACK } from '../../../supabase/functions/support-assistant/helpPack';
import {
  articleReply,
  findAnswer,
  languageOf,
  mask,
  type Lang,
  type Saved,
} from '../../../supabase/functions/support-assistant/layer1';
import { HELP_QUESTIONS } from './questions';

const find = (q: string, lang: Lang, saved: Saved[] = []) =>
  findAnswer(HELP_PACK, q, lang, saved, scoreDocs, askedWords);

test('the 252 test questions: the language is right, and an article answering alone is the right one', () => {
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
  expect(wrong.length).toBeLessThanOrEqual(1);
});

test('the language they write in wins over the app language', () => {
  expect(languageOf('How do I add a service?', 'ar')).toBe('en');
  expect(languageOf('كيف أضيف خدمة', 'en')).toBe('ar');
  expect(languageOf('سروس کیسے شامل کریں', 'en')).toBe('ur');
  expect(languageOf('सर्विस कैसे जोड़ें', 'en')).toBe('hi');
  expect(languageOf('¿Cómo agrego un servicio?', 'en')).toBe('es');
  expect(languageOf('Comment ajouter un service ?', 'en')).toBe('fr');
  expect(languageOf('sales report', 'pt')).toBe('pt');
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
