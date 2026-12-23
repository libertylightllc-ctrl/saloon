import { COUNTRIES } from '@/lib/countries';

import { HOLIDAY_DATES, HOLIDAY_NAMES } from './data';
import { MORE_DATES } from './more';
import { nextRamadan, suggestHolidays } from './suggest';

const suggest = (country: string, today: string) =>
  suggestHolidays(HOLIDAY_DATES[country] ?? MORE_DATES[country] ?? [], HOLIDAY_NAMES, today);

describe('suggested holidays', () => {
  it('knows every country of the app, for five years', () => {
    for (const { code } of COUNTRIES) {
      const rows = HOLIDAY_DATES[code] ?? MORE_DATES[code] ?? [];
      expect([code, new Set(rows.map((r) => r[0].slice(0, 4))).size]).toEqual([code, 5]);
    }
  });

  it('names every holiday of the main countries in seven languages', () => {
    for (const names of Object.values(HOLIDAY_NAMES)) {
      expect(names).toHaveLength(7);
      expect(names.every((n) => n.trim().length > 0)).toBe(true);
    }
    for (const rows of Object.values(HOLIDAY_DATES)) for (const r of rows) expect(HOLIDAY_NAMES[r[1]]).toBeDefined();
  });

  it('marks days that depend on the moon, and offers a yearly repeat only for fixed dates', () => {
    const uae = suggest('AE', '2027-01-10');
    const eid = uae.find((h) => h.key === 'eid_al_fitr')!;
    expect(eid).toMatchObject({ from: '2027-03-09', estimated: true, fixed: false });
    expect(eid.names.ar).toBe('عيد الفطر');
    expect(uae.find((h) => h.key === 'new_years_day')).toMatchObject({ from: '2028-01-01', fixed: true });
    const uk = suggest('GB', '2027-01-10');
    expect(uk.find((h) => h.key === 'good_friday')).toMatchObject({ estimated: false, fixed: false });
    expect(uk.find((h) => h.key === 'christmas_eve')).toMatchObject({ from: '2027-12-24', fixed: true });
  });

  it('keeps a local holiday in English outside the main countries', () => {
    const japan = suggest('JP', '2027-01-10');
    expect(japan.find((h) => h.key === 'Marine Day')?.names).toEqual({ en: 'Marine Day' });
    expect(japan.find((h) => h.key === 'constitution_day')?.names.es).toBe('Día de la Constitución');
  });

  it('finds Ramadan, also while it runs', () => {
    expect(nextRamadan('2027-01-10')).toEqual({ from: '2027-02-08', to: '2027-03-08' });
    expect(nextRamadan('2027-02-20')).toEqual({ from: '2027-02-08', to: '2027-03-08' });
    expect(nextRamadan('2027-03-09')?.from).toBe('2028-01-28');
  });
});
