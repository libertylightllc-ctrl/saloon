// The help assistant (Help A to Z, Part 4; free forever). Called by the database when someone writes in Help & support
// (dispatch_support_assistant) and every 2 minutes as a retry; each waiting conversation is claimed before it is
// answered. In order:
//   1. Layer 1, no AI: a saved answer, a "not yet" answer or the article that clearly answers the question
//      (layer1.ts, from helpPack.ts: the app's own articles and words).
//   2. Layer 2, free AI: Groq, then Cloudflare Workers AI when Groq is used up or fails. The request carries only the
//      best 3 articles, the app's words in their language and their login type: never a name, a salon, a phone or an
//      email (their messages are masked first). The AI may answer only from those articles, give a General Tip
//      (labelled; at most 10 a day across Saloqo), or hand over.
//   3. Layer 3: a person (the conversation waits in the Console; the platform owners are emailed after five minutes).
// Secrets, set by the owner: GROQ_API_KEY; CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN. Without them Layer 1
// answers what it can and the rest goes to a person. GROQ_BASE_URL / CLOUDFLARE_BASE_URL point at the local stand-in
// (ai-sink) in development and are ignored on the live project (../_shared/env.ts).
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.109.0';

import { askedWords, scoreDocs } from '../_shared/helpSearch.ts';
import { ARTICLE_CHECKS, checksFor } from '../_shared/setupChecks.ts';
import { cors, json } from '../_shared/staff.ts';
import { ask, type CallLog, INSTRUCTIONS, providers, RateLimited } from './ai.ts';
import { HELP_PACK } from './helpPack.ts';
import { PLAN_ARTICLES, planFacts, type PriceList } from './planFacts.ts';
import {
  articleForAi,
  articleReply,
  findAnswer,
  type Found,
  type Lang,
  languageOf,
  mask,
  questionReply,
  questionsForAi,
  type Saved,
  savedReply,
  tipReply,
} from './layer1.ts';
import { appWordsSection, wordLanguages } from './wordsSection.ts';

interface Waiting {
  thread_id: string;
  signed_in: boolean;
  who: string | null;
  role: string | null;
  salon: string | null;
  country_code: string | null;
  modes: string | null;
  plan_active: boolean | null;
  people: number | null;
  context: Record<string, string> | null;
  messages: { author: 'user' | 'support' | 'assistant'; body: string }[] | null;
}

/** What to send: the text, its layer, and the article (or "not yet" id) behind it. */
interface Reply {
  body: string;
  layer: 'saved' | 'article' | 'not_yet' | 'ai' | 'tip' | 'handover';
  article?: string | null;
}

const TIPS_A_DAY = 10;

// A person, in the language they wrote in (the English one is also what the browser tests look for).
const HANDOVER: Record<Lang, string> = {
  en: 'Thanks for your message. A person from the Saloqo team will follow up here.',
  ar: 'شكرًا لرسالتك. سيتابع معك أحد أعضاء فريق Saloqo هنا.',
  hi: 'आपके संदेश के लिए धन्यवाद। Saloqo टीम का कोई सदस्य यहीं आपसे संपर्क करेगा।',
  ur: 'آپ کے پیغام کا شکریہ۔ Saloqo ٹیم کا کوئی رکن یہیں آپ سے رابطہ کرے گا۔',
  es: 'Gracias por tu mensaje. Una persona del equipo de Saloqo te responderá aquí.',
  fr: 'Merci pour votre message. Une personne de l’équipe Saloqo vous répondra ici.',
  pt: 'Obrigado pela sua mensagem. Uma pessoa da equipe Saloqo vai responder aqui.',
};

/** "A person, please" in the 7 languages: straight to Layer 3, no AI. */
const PERSON =
  /\b(human|real person|a person|an agent|talk to someone|someone from saloqo|persona real|un humano|una persona|une personne|un humain|conseiller|uma pessoa|atendente|insaan|kisi se baat)\b|شخص حقيقي|موظف الدعم|إنسان|انسان سے|بندے سے بات|इंसान|किसी व्यक्ति/i;

/** What they wrote, oldest first. */
const theirs = (w: Waiting) =>
  (w.messages ?? []).filter((m) => m.author === 'user').map((m) => m.body);

/** About them, for the AI: never a name, a salon's name, a phone or an email. */
function aboutThem(w: Waiting, lang: Lang): string {
  const roles = HELP_PACK.langs.en!.roles;
  return [
    `Answer in: ${lang}.`,
    w.signed_in
      ? `They are signed in as: ${roles[w.role ?? ''] ?? 'a member'}. Salon country: ${w.country_code ?? 'unknown'}.`
      : 'They are not signed in (a visitor, or an owner away from the app): give the steps as the owner would follow them, done in the app once signed in.',
    w.context?.screen ? `Last screen they opened: ${w.context.screen}.` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** Their conversation for the AI: the last 6 turns, their words masked. */
const turns = (w: Waiting) =>
  (w.messages ?? []).slice(-6).map((m) => ({
    role: m.author === 'user' ? 'user' : 'assistant',
    content: m.author === 'user' ? mask(m.body) : m.body,
  }));

/** Today's plan prices for one country, as the website shows them there; nothing when they can't be read (the AI then
 *  quotes no price). */
async function pricesNow(admin: SupabaseClient): Promise<(country: string | null) => string> {
  const [{ data: list }, { data: s }] = await Promise.all([
    admin.rpc('price_list_full'),
    admin.from('platform_settings').select('billing_enabled').single(),
  ]);
  return (country) => (list && s ? planFacts(list as PriceList, s.billing_enabled, country) : '');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    {
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data, error } = await admin.rpc('claim_support_assistant');
  if (error) return json({ error: error.message }, 500);
  const waiting = (data ?? []) as Waiting[];
  if (!waiting.length) return json({ answered: 0, waiting: 0, problems: [] });

  const [{ data: savedRows }, { data: threads }] = await Promise.all([
    admin
      .from('support_saved_replies')
      .select('id, body, language, article_id, phrases')
      .is('removed_at', null)
      .neq('phrases', '{}'),
    admin
      .from('support_threads')
      .select('id, business_id')
      .in(
        'id',
        waiting.map((w) => w.thread_id),
      ),
  ]);
  const saved = (savedRows ?? []) as Saved[];
  const businessOf = new Map(
    (threads ?? []).map((t) => [t.id as string, t.business_id as string | null]),
  );
  let ai = providers();
  let prices: ((country: string | null) => string) | null = null;
  const problems: string[] = [];

  const logFor =
    (w: Waiting): CallLog =>
    async ({ p, status, error, usage, ms }) => {
      const { error: e } = await admin.rpc('support_ai_call', {
        p_thread: w.thread_id,
        p_provider: p.name,
        p_model: p.model,
        p_purpose: 'answer',
        p_status: status,
        p_error: error ?? null,
        p_prompt: usage?.prompt_tokens ?? null,
        p_completion: usage?.completion_tokens ?? null,
        p_total: usage?.total_tokens ?? null,
        p_ms: ms,
      });
      if (e) console.error(`support-assistant: could not save the AI call: ${e.message}`);
    };

  async function tipsToday(): Promise<number> {
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    const { count } = await admin
      .from('support_messages')
      .select('id', { count: 'exact', head: true })
      .eq('layer', 'tip')
      .gte('created_at', since.toISOString());
    return count ?? 0;
  }

  /** Layer 2, then 3: the free AI with the best articles; a person when it can't or won't answer. */
  async function withAi(w: Waiting, lang: Lang, found: number[]): Promise<Reply> {
    const handover: Reply = { body: HANDOVER[lang], layer: 'handover' };
    if (!ai.length) return handover;
    const { articles: top, text: common } = questionsForAi(
      HELP_PACK,
      lang,
      found,
      theirs(w).at(-1) ?? '',
      scoreDocs,
      askedWords,
    );
    const ids = top.map((i) => HELP_PACK.articles[i]!.id);
    const aboutPlan = ids.some((id) => PLAN_ARTICLES.has(id));
    if (aboutPlan) prices ??= await pricesNow(admin);
    const plan = aboutPlan && prices ? prices(w.country_code ?? null) : '';
    const sources = top.length
      ? top.map((i) => articleForAi(HELP_PACK, lang, i)).join('\n\n')
      : '(No article matches this question.)';
    const words = appWordsSection(wordLanguages(lang, theirs(w).at(-1) ?? ''));
    const messages = [
      {
        role: 'system',
        content: `${INSTRUCTIONS}\n\n${words}\n\nHelp articles:\n${sources}${common ? `\n\nCommon questions (part of these articles):\n${common}` : ''}${plan ? `\n\n${plan}` : ''}`,
      },
      ...turns(w),
      { role: 'system', content: aboutThem(w, lang) },
    ];
    for (const p of [...ai]) {
      try {
        const a = await ask(p, messages, logFor(w));
        if (a.kind === 'handover' || !a.reply) return handover;
        if (a.kind === 'tip') {
          if ((await tipsToday()) >= TIPS_A_DAY) return handover;
          return { body: tipReply(HELP_PACK, lang, a.reply, a.topic ?? 'other'), layer: 'tip' };
        }
        // Never invents: an answer needs one of the articles it was given.
        if (!ids.length) return handover;
        return {
          body: a.reply,
          layer: 'ai',
          article: a.article && ids.includes(a.article) ? a.article : ids[0],
        };
      } catch (e) {
        problems.push((e instanceof Error ? e.message : String(e)).slice(0, 300));
        if (e instanceof RateLimited) ai = ai.filter((x) => x !== p);
      }
    }
    return handover;
  }

  /** The answer for one conversation. */
  async function replyTo(w: Waiting): Promise<Reply> {
    const asked = theirs(w);
    const question = asked.at(-1);
    const last = (w.messages ?? []).at(-1);
    if (!question || last?.author !== 'user') throw new Error('no question');
    const lang = languageOf(question, w.context?.language);
    if (PERSON.test(question)) return { body: HANDOVER[lang], layer: 'handover' };
    const found: Found = findAnswer(HELP_PACK, question, lang, saved, scoreDocs, askedWords);
    // The article's setup checks that fail at the branch they had open (read only; none for visitors). A failed read
    // leaves the line out rather than holding the answer back.
    const setupChecks = async (article: string): Promise<string[]> => {
      if (!w.signed_in || !ARTICLE_CHECKS[article]) return [];
      const { data, error: e } = await admin.rpc('help_setup_checks_chat', {
        p_thread: w.thread_id,
      });
      if (e) console.error(`support-assistant: could not read the setup checks: ${e.message}`);
      return checksFor(article, Array.isArray(data) ? (data as string[]) : []);
    };
    if (found.layer === 'saved') {
      const { error: e } = await admin.rpc('help_saved_used', { p_reply: found.saved.id });
      if (e) console.error(`support-assistant: could not count the saved answer: ${e.message}`);
      return {
        body: savedReply(found.saved, w.who, w.salon),
        layer: 'saved',
        article: found.saved.article_id,
      };
    }
    if (found.layer === 'not_yet') {
      const n = HELP_PACK.langs[lang]!.notYet[found.index]!;
      return {
        body: `${n.t}\n${n.a}`,
        layer: 'not_yet',
        article: HELP_PACK.notYet[found.index]!.replace(/_/g, '-'),
      };
    }
    if (found.layer === 'question')
      return {
        body: questionReply(HELP_PACK, lang, found, w.signed_in ? w.role : null),
        layer: 'article',
        article: HELP_PACK.articles[found.index]!.id,
      };
    if (found.layer === 'article') {
      const id = HELP_PACK.articles[found.index]!.id;
      return {
        body: articleReply(
          HELP_PACK,
          lang,
          found.index,
          w.signed_in ? w.role : null,
          await setupChecks(id),
        ),
        layer: 'article',
        article: id,
      };
    }
    // A first question no article touches is kept (masked, 90 days) so the team can write one.
    if (asked.length === 1 && found.best < 3) {
      const { error: e } = await admin.from('help_misses').insert({
        business_id: businessOf.get(w.thread_id) ?? null,
        question: mask(question).slice(0, 300) || '-',
        language: lang,
        role: w.signed_in ? w.role : null,
        source: 'chat',
      });
      if (e) console.error(`support-assistant: could not keep the question: ${e.message}`);
    }
    // A follow-up ("it didn't work") is searched with the whole conversation, for the AI's articles.
    const all =
      asked.length > 1
        ? findAnswer(HELP_PACK, asked.join('\n'), lang, [], scoreDocs, askedWords)
        : found;
    const top =
      all.layer === null
        ? all.top
        : all.layer === 'article' || all.layer === 'question'
          ? [all.index]
          : found.layer === null
            ? found.top
            : [];
    return withAi(w, lang, top);
  }

  let answered = 0;
  for (const w of waiting) {
    try {
      const reply = await replyTo(w);
      const { error: saveError } = await admin.rpc('support_assistant_reply', {
        p_thread: w.thread_id,
        p_body: reply.body.slice(0, 2000),
        p_handover: reply.layer === 'handover',
        p_layer: reply.layer,
        p_article: reply.article ?? null,
      });
      if (saveError) throw saveError;
      answered++;
    } catch (e) {
      // Tried again on the next run; a person is emailed if nobody has answered in five minutes.
      const why = e instanceof Error ? e.message : String(e);
      console.error(`support-assistant: could not answer ${w.thread_id}: ${why}`);
      problems.push(why.slice(0, 300));
      await admin.rpc('unclaim_support_assistant', { p_thread: w.thread_id });
    }
  }
  return json({ answered, waiting: waiting.length - answered, problems });
});
