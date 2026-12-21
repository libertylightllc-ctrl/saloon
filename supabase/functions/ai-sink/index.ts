// Local stand-in for the help assistant's free AI (the local stack's GROQ_BASE_URL and CLOUDFLARE_BASE_URL), so tests
// never call a real API. Never deployed. It answers OpenAI-style chat completions with the assistant's JSON: a question
// about passwords gets steps; one about refunds, or asking for a person, is handed over; one about bringing customers
// back gets a General Tip; anything else gets a short answer naming the first article it was given. A question with
// "groq down" is refused by the Groq stand-in as used up (429), so the Cloudflare backup can be tested.
type Turn = { role: string; content: string };

Deno.serve(async (req) => {
  const body = (await req.json().catch(() => null)) as { model?: string; messages?: Turn[] } | null;
  const last = [...(body?.messages ?? [])].reverse().find((m) => m.role === 'user');
  const text = last?.content ?? '';
  const article = /Article "([a-z0-9-]+)"/.exec(body?.messages?.[0]?.content ?? '')?.[1] ?? null;
  const groq = !String(body?.model ?? '').startsWith('@cf/');
  if (groq && /groq down/i.test(text))
    return new Response(JSON.stringify({ error: { message: 'Rate limit reached (stand-in)' } }), {
      status: 429,
      headers: { 'Content-Type': 'application/json' },
    });
  const answer = /refund|person|human/i.test(text)
    ? {
        reply: 'Thanks for your message. A person from the Saloqo team will follow up here.',
        kind: 'handover',
      }
    : /password/i.test(text)
      ? {
          reply: 'On the sign-in page tap "Forgot password?" and enter the code we email you.',
          kind: 'answer',
        }
      : /come back|bring.*customers/i.test(text)
        ? {
            reply: 'Send a thank-you message a week after each visit.',
            kind: 'tip',
            topic: 'other',
          }
        : {
            reply: `Here is how (${groq ? 'groq' : 'cloudflare'}): follow the steps in Help.`,
            kind: 'answer',
          };
  console.log(`ai-sink (${groq ? 'groq' : 'cloudflare'}): "${text.slice(0, 60)}" → ${answer.kind}`);
  const reply = {
    id: `chatcmpl-${crypto.randomUUID()}`,
    object: 'chat.completion',
    model: body?.model,
    choices: [
      {
        index: 0,
        message: {
          role: 'assistant',
          content: JSON.stringify({ article, topic: null, ...answer }),
        },
        finish_reason: 'stop',
      },
    ],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  };
  return new Response(JSON.stringify(reply), { headers: { 'Content-Type': 'application/json' } });
});
