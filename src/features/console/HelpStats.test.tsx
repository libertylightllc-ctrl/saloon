/**
 * The Console's help cards (Help A to Z, Part 5): AI use today against the free plans (Groq: 100 requests and 200,000
 * tokens a day; Cloudflare: 10,000 neurons a day, estimated from the tokens), turning the danger tone at 80%, and the
 * questions, "No" answers and feature asks.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { CLOUDFLARE_FREE, dayLines, GROQ_FREE, nearLimit, neurons, type AiDay } from './aiLimits';
import { HelpStatsCards } from './HelpStats';
import type { HelpStats } from './helpStatsApi';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({
  supabase: { rpc: (...args: unknown[]) => mockRpc(...(args as [])) },
}));

const day = (v: Partial<AiDay>): AiDay => ({
  provider: 'groq',
  calls: 0,
  ok: 0,
  refused: 0,
  prompt_tokens: 0,
  completion_tokens: 0,
  tips: 0,
  ...v,
});

describe('free limits', () => {
  it('are the Groq free plan for gpt-oss-120b and Cloudflare’s free neurons', () => {
    expect(GROQ_FREE).toEqual({
      requestsPerDay: 100,
      tokensPerDay: 200_000,
      requestsPerMinute: 10,
      tokensPerMinute: 8_000,
    });
    expect(CLOUDFLARE_FREE.neuronsPerDay).toBe(10_000);
  });

  it('estimates Cloudflare neurons from the tokens, rounded up', () => {
    expect(neurons(0, 0)).toBe(0);
    expect(neurons(1_000_000, 0)).toBe(31_818);
    expect(neurons(0, 1_000_000)).toBe(68_182);
    // 6,000 in + 300 out = 190.908 + 20.4546 → 212
    expect(neurons(6_000, 300)).toBe(212);
    expect(neurons(1, 0)).toBe(1);
  });

  it('turns the danger tone at 80% of a limit', () => {
    expect(nearLimit(79, 100)).toBe(false);
    expect(nearLimit(80, 100)).toBe(true);
    expect(nearLimit(120, 100)).toBe(true);
    expect(nearLimit(8, 10)).toBe(true);
    expect(nearLimit(7, 10)).toBe(false);
  });

  it('counts Groq requests and tokens, Cloudflare neurons', () => {
    expect(dayLines(day({ calls: 85, prompt_tokens: 100_000, completion_tokens: 20_000 }))).toEqual(
      [
        { key: 'requests', used: 85, limit: 100, near: true },
        { key: 'tokens', used: 120_000, limit: 200_000, near: false },
      ],
    );
    expect(
      dayLines(day({ provider: 'cloudflare', prompt_tokens: 200_000, completion_tokens: 20_000 })),
    ).toEqual([{ key: 'neurons', used: 7_728, limit: 10_000, near: false }]);
    expect(dayLines(day({ provider: 'other' }))).toEqual([]);
  });
});

jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

warmUpRendering();

const stats: HelpStats = {
  ai_today: [
    day({
      calls: 90,
      ok: 88,
      refused: 2,
      prompt_tokens: 50_000,
      completion_tokens: 5_000,
      tips: 3,
    }),
    day({
      provider: 'cloudflare',
      calls: 4,
      ok: 4,
      prompt_tokens: 20_000,
      completion_tokens: 2_000,
      tips: 5,
    }),
  ],
  misses: Array.from({ length: 12 }, (_, i) => ({
    question: `how do I do thing ${i + 1}`,
    language: 'en',
    role: i === 0 ? null : 'owner',
    source: i % 2 ? 'chat' : 'search',
    at: new Date(Date.UTC(2026, 11, 21, 10, 59 - i)).toISOString(),
  })),
  not_helped: [{ article: 'booking-page', no: 3, yes: 1 }],
  asks: [{ feature: 'sms_reminders', country: 'AE', salons: 2 }],
};

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await renderInApp(
    <QueryClientProvider client={client}>
      <HelpStatsCards />
    </QueryClientProvider>,
  );
}

it('shows AI use against the free limits, in the danger tone from 80%', async () => {
  mockRpc.mockResolvedValue({ data: stats, error: null });
  await show();
  expect(await screen.findByTestId('console-ai-today')).toHaveTextContent(/AI Use Today/);
  expect(mockRpc).toHaveBeenCalledWith('admin_help_stats', { p_days: 30 });
  expect(screen.getByTestId('console-ai-groq-requests')).toHaveTextContent(
    /Requests: 90 of 100 a day/,
  );
  expect(screen.getByTestId('console-ai-groq-requests-danger')).toHaveTextContent('90%');
  expect(screen.getByTestId('console-ai-groq-tokens')).toHaveTextContent(/55,000 of 200,000/);
  expect(screen.getByTestId('console-ai-groq-tokens-ok')).toHaveTextContent('27%');
  // 20,000 × 31,818 / 1e6 + 2,000 × 68,182 / 1e6 = 636.36 + 136.364 → 773
  expect(screen.getByTestId('console-ai-cloudflare-neurons')).toHaveTextContent(/773 of 10,000/);
  expect(screen.getByTestId('console-ai-groq')).toHaveTextContent(/Refused \(too many, 429\): 2/);
  expect(screen.getByTestId('console-ai-tips')).toHaveTextContent(/General Tips: 8 of 10/);
  expect(screen.getByTestId('console-ai-tips-danger')).toBeTruthy();
  expect(screen.getByTestId('console-ai-today')).toHaveTextContent(
    /10 requests and 8,000 tokens a minute/,
  );
});

it('lists questions with no article, 10 first, then Show More; "No" answers and feature asks', async () => {
  mockRpc.mockResolvedValue({ data: stats, error: null });
  await show();
  const misses = await screen.findByTestId('console-help-misses');
  expect(misses).toHaveTextContent(/how do I do thing 1/);
  expect(misses).toHaveTextContent(/Not signed in/);
  expect(misses).not.toHaveTextContent(/thing 11/);
  await act(async () => fireEvent.press(screen.getByTestId('console-help-misses-more')));
  expect(screen.getByTestId('console-help-misses')).toHaveTextContent(/thing 12/);
  expect(screen.getByTestId('console-help-not-helped')).toHaveTextContent(
    /Your booking page: turn it on/,
  );
  expect(screen.getByTestId('console-help-not-helped')).toHaveTextContent(/No 3 · Yes 1/);
  expect(screen.getByTestId('console-help-asks')).toHaveTextContent(
    /Text message \(SMS\) reminders/,
  );
  expect(screen.getByTestId('console-help-asks')).toHaveTextContent(/Salons: 2/);
});

it('shows nothing when the stats cannot be read', async () => {
  mockRpc.mockResolvedValue({ data: null, error: new Error('not_allowed') });
  await show();
  await act(async () => {});
  expect(screen.queryByTestId('console-help-stats')).toBeNull();
});
