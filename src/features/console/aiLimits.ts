/**
 * The free AI plans behind the help (Help A to Z, Part 5: the Console's AI Use Today card). Kept in one place so a
 * change of plan is one edit here.
 *
 * Groq, model openai/gpt-oss-120b, Free Plan: https://console.groq.com/docs/rate-limits (Free Plan tab, read 21 Dec
 * 2026): 100 requests a day, 200,000 tokens a day, 10 requests a minute, 8,000 tokens a minute.
 *
 * Cloudflare Workers AI, free: 10,000 neurons a day (https://developers.cloudflare.com/workers-ai/platform/pricing/).
 * gpt-oss-120b costs 31,818 neurons per million input tokens and 68,182 per million output tokens; the day starts at
 * 00:00 UTC (admin_help_stats counts from then).
 */
export const GROQ_FREE = {
  requestsPerDay: 100,
  tokensPerDay: 200_000,
  requestsPerMinute: 10,
  tokensPerMinute: 8_000,
} as const;

export const CLOUDFLARE_FREE = {
  neuronsPerDay: 10_000,
  neuronsPerMillionIn: 31_818,
  neuronsPerMillionOut: 68_182,
} as const;

/** General Tips a day (the chat's tip line; the help function stops at this many). */
export const TIPS_PER_DAY = 10;

/** At or past this share of a limit, the line turns the danger tone. */
export const WARN_SHARE = 0.8;

/** Cloudflare's neurons for the tokens used, rounded up. */
export function neurons(promptTokens: number, completionTokens: number): number {
  return Math.ceil(
    (promptTokens * CLOUDFLARE_FREE.neuronsPerMillionIn +
      completionTokens * CLOUDFLARE_FREE.neuronsPerMillionOut) /
      1_000_000,
  );
}

/** Whether a use is near (or past) its limit. */
export const nearLimit = (used: number, limit: number) => limit > 0 && used / limit >= WARN_SHARE;

export interface AiDay {
  provider: string;
  calls: number;
  ok: number;
  refused: number;
  prompt_tokens: number;
  completion_tokens: number;
  tips: number;
}

export interface UseLine {
  key: 'requests' | 'tokens' | 'neurons';
  used: number;
  limit: number;
  near: boolean;
}

/** What a provider used today against its free limits (an unknown provider: none). */
export function dayLines(day: AiDay): UseLine[] {
  const line = (key: UseLine['key'], used: number, limit: number): UseLine => ({
    key,
    used,
    limit,
    near: nearLimit(used, limit),
  });
  if (day.provider === 'groq') {
    return [
      line('requests', Number(day.calls), GROQ_FREE.requestsPerDay),
      line(
        'tokens',
        Number(day.prompt_tokens) + Number(day.completion_tokens),
        GROQ_FREE.tokensPerDay,
      ),
    ];
  }
  if (day.provider === 'cloudflare') {
    return [
      line(
        'neurons',
        neurons(Number(day.prompt_tokens), Number(day.completion_tokens)),
        CLOUDFLARE_FREE.neuronsPerDay,
      ),
    ];
  }
  return [];
}
