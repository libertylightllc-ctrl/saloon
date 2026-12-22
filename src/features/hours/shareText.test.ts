import type { TFunction } from 'i18next';

import { shareBlock, shareMessage } from './shareText';

const t = ((key: string, v?: Record<string, string>) => (v ? `${key} ${v.hours}` : key)) as unknown as TFunction;
const ramadan = {
  kind: 'open' as const, name: null, names: { en: 'Ramadan', ar: 'رمضان' }, from: '2027-02-08', to: '2027-03-09',
  hours: [[1200, 1560]] as [number, number][], friday_hours: [[1260, 1560]] as [number, number][], estimated: true,
};

describe('Share These Hours', () => {
  it('names the holiday in each language, with dates, hours, Friday and the moon note', () => {
    const en = shareBlock(ramadan, 'en', t);
    expect(en.title).toBe('Ramadan');
    expect(en.lines).toHaveLength(4);
    expect(en.lines[0]).toContain('8 Feb 2027');
    expect(en.lines[0]).toContain('9 Mar 2027');
    expect(en.lines[1]?.replace(/\u2060/g, '').replace(/\u00a0/g, ' ')).toMatch(/^(8:00 PM – 2:00 AM|20:00 – 02:00)$/);
    expect(shareBlock(ramadan, 'ar', t).title).toBe('رمضان');
  });

  it("uses the owner's own name, and says closed for one day", () => {
    const b = shareBlock({ ...ramadan, kind: 'closed', name: 'Painting', to: ramadan.from, estimated: false }, 'en', t);
    expect(b.title).toBe('Painting');
    expect(b.lines).toEqual([expect.stringContaining('8 Feb 2027'), 'hours.closed']);
    expect(shareMessage('Demo Salon', [b]).startsWith('Demo Salon\n\nPainting\n')).toBe(true);
  });
});
