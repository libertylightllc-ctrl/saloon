/**
 * The emails to salon owners (owner's brief C4) are written by the plan-alert function from a copy of the app's own
 * translations. This fails while that copy is out of date: run node scripts/owner-email-text.mjs.
 */
import { OWNER_EMAIL_TEXT } from '../../supabase/functions/_shared/ownerEmailText';

import ar from './ar.json';
import en from './en.json';
import es from './es.json';
import fr from './fr.json';
import hi from './hi.json';
import pt from './pt.json';
import ur from './ur.json';

const LOCALES = { en, ar, es, fr, hi, pt, ur };

it.each(Object.entries(LOCALES))('the owner emails in %s are the app’s own words', (language, locale) => {
  expect(OWNER_EMAIL_TEXT[language as keyof typeof OWNER_EMAIL_TEXT]).toEqual({
    ...locale.ownerEmail,
    path: [locale.more.title, locale.more.rows.settings, locale.more.rows.plan].join(language === 'ar' || language === 'ur' ? ' ← ' : ' → '),
  });
});
