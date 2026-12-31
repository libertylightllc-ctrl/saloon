/**
 * Arabic for date-fns, with each weekday's full name wherever a weekday is written: "الثلاثاء 15 ديسمبر", never
 * "ثلاثاء 15 ديسمبر" (the owner's check of 15 Dec 2026). date-fns's short Arabic names drop the "ال"; Arabic has no
 * customary short form, so short and full are the same. The one-letter column heads (narrow) stay as date-fns has them.
 * Everything else (months, day periods, parsing) is date-fns's Arabic.
 */
import type { Day, Locale, LocalizeFnOptions } from 'date-fns';
import { ar as base } from 'date-fns/locale/ar';

/** Sunday first, as Date.getDay() counts. */
export const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'] as const;

export const ar: Locale = {
  ...base,
  localize: {
    ...base.localize,
    day: (day: Day, options?: LocalizeFnOptions) => (options?.width === 'narrow' ? base.localize.day(day, options) : AR_DAYS[day]),
  },
};
