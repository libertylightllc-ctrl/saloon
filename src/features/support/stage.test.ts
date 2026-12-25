import { i18n, initI18n } from '@/lib/i18n';

import { fillReply, needsReason, replyLine, spanText, stageCounts } from './stage';

beforeAll(async () => {
  await initI18n('en');
});
const t = (...a: Parameters<typeof i18n.t>) => i18n.t(...a);

it('counts the conversations in each status', () => {
  expect(
    stageCounts([{ stage: 'waiting_team' }, { stage: 'waiting_team' }, { stage: 'closed' }]),
  ).toEqual({
    waiting_team: 2,
    new: 0,
    waiting_salon: 0,
    solved: 0,
    closed: 1,
  });
});

it('asks for a reason only while nobody has answered the last message', () => {
  expect(needsReason('waiting_team', 'solved')).toBe(true);
  expect(needsReason('new', 'closed')).toBe(true);
  expect(needsReason('waiting_salon', 'solved')).toBe(false);
  expect(needsReason('solved', 'closed')).toBe(false);
  expect(needsReason('closed', 'waiting_team')).toBe(false);
});

it('says how long in minutes, hours or days', () => {
  expect(spanText(t as never, 45)).toBe('45 min');
  expect(spanText(t as never, 135)).toBe('2 h 15 min');
  expect(spanText(t as never, 3 * 24 * 60 + 5)).toBe('3 days');
  expect(spanText(t as never, 24 * 60)).toBe('1 day');
});

it('shows the first reply, or how long it has waited for one', () => {
  const now = new Date('2026-11-27T12:00:00Z').getTime();
  expect(
    replyLine(
      t as never,
      {
        stage: 'waiting_salon',
        stage_at: '2026-11-27T10:00:00Z',
        first_asked_at: '2026-11-27T08:00:00Z',
        first_reply_at: '2026-11-27T10:15:00Z',
      },
      undefined,
      now,
    ),
  ).toEqual(['Question of 2026-11-27: first reply in 2 h 15 min']);
  expect(
    replyLine(
      t as never,
      {
        stage: 'waiting_team',
        stage_at: '2026-11-24T11:00:00Z',
        first_asked_at: '2026-11-24T10:58:00Z',
        first_reply_at: null,
      },
      undefined,
      now,
    ),
  ).toEqual(['No reply from a person yet', 'Waiting 3 days']);
});

it('times the latest question the team answered, with the day it was asked (owner, 20 Dec 2026)', () => {
  const now = new Date('2026-12-20T14:00:00Z').getTime();
  // A chat begun 16 Dec, first answered 18 Dec; today's question at 09:50 answered at 13:09.
  const row = {
    stage: 'waiting_salon' as const,
    stage_at: '2026-12-20T13:09:00Z',
    first_asked_at: '2026-12-16T21:25:00Z',
    first_reply_at: '2026-12-18T14:30:00Z',
    round_asked_at: '2026-12-20T09:50:00Z',
    round_reply_at: '2026-12-20T13:09:00Z',
  };
  expect(replyLine(t as never, row, () => '20 Dec', now)).toEqual([
    'Question of 20 Dec: first reply in 3 h 19 min',
  ]);
  // A question of 12 Oct answered on 28 Nov says so, rather than a bare "46 days" on a chat dated 28 Nov.
  expect(
    replyLine(
      t as never,
      {
        stage: 'waiting_salon',
        stage_at: '2026-11-28T14:00:00Z',
        first_asked_at: '2026-10-12T16:41:00Z',
        first_reply_at: '2026-11-28T14:00:00Z',
        round_asked_at: '2026-10-12T16:41:00Z',
        round_reply_at: '2026-11-28T14:00:00Z',
      },
      () => '12 Oct',
      now,
    ),
  ).toEqual(['Question of 12 Oct: first reply in 46 days']);
});

it('fills a saved reply with the name and salon, and reads cleanly without them', () => {
  expect(
    fillReply('Hi {name}, thanks for writing from {salon}.', {
      name: 'Layla',
      salon: 'Palm Salon',
    }),
  ).toBe('Hi Layla, thanks for writing from Palm Salon.');
  expect(fillReply('Hi {name}, we are on it.', { name: null })).toBe('Hi, we are on it.');
});
