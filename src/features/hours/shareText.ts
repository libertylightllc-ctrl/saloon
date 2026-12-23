/** "Share These Hours": the message for customers in the salon's own language, then in English. Pure; tested. */
import type { TFunction } from 'i18next';

import { formatBusinessDate } from '@/lib/dates';
import type { Language } from '@/lib/i18n';

import type { SpecialNotice } from './api';
import { rangesText } from './time';

export interface ShareBlock {
  language: Language;
  title: string;
  lines: string[];
}

type Shared = Pick<SpecialNotice, 'kind' | 'name' | 'names' | 'from' | 'to' | 'hours' | 'friday_hours' | 'estimated'>;

export function shareBlock(s: Shared, language: Language, t: TFunction): ShareBlock {
  const say = t as unknown as (key: string, values?: Record<string, string>) => string;
  const day = (d: string) => formatBusinessDate(d, 'EEE d MMM yyyy', language);
  const closed = say('hours.closed');
  return {
    language,
    title: s.name ?? s.names?.[language] ?? s.names?.en ?? say(s.kind === 'closed' ? 'hours.closed' : 'hours.title'),
    lines: [
      s.from === s.to ? day(s.from) : `${day(s.from)} – ${day(s.to)}`,
      s.kind === 'closed' ? closed : rangesText(s.hours ?? [], language),
      ...(s.kind === 'open' && s.friday_hours ? [say('hours.fridayLine', { hours: rangesText(s.friday_hours, language) })] : []),
      ...(s.estimated ? [say('hours.share.estimated')] : []),
    ],
  };
}

export const shareMessage = (salon: string, blocks: readonly ShareBlock[]): string =>
  [salon, ...blocks.map((b) => [b.title, ...b.lines].join('\n'))].join('\n\n');
