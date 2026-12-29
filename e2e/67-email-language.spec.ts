/**
 * Sign-in emails in the person's language (Batch 2, item 6, approved 14 Dec 2026): the password reset email and the
 * "Confirm your email" email in the language saved on the account; Arabic and Urdu right to left; no language saved:
 * English as before. The subject line is in Arabic, Urdu or Hindi, else English (Supabase takes at most 255 characters
 * for a subject: Arafath's choice, 14 Dec 2026), so a Spanish account gets the English subject and a Spanish email.
 * The emails come from supabase/templates and config.toml (scripts/auth-emails.mjs).
 */
import ar from '../src/locales/ar.json';
import en from '../src/locales/en.json';
import es from '../src/locales/es.json';
import hi from '../src/locales/hi.json';
import ur from '../src/locales/ur.json';

import { admin, createOwner, latestCode } from './support/api';
import { MAILPIT_URL } from './support/env';
import { expect, test } from './support/fixtures';

const APP = 'Saloqo';
const words = { en, ar, ur, hi, es } as const;
/** The subject lines: [password reset, confirm your email, a changed address]. */
const SUBJECTS = {
  en: ['Your password reset code', 'Confirm your email', 'Confirm your new email'],
  ar: ['رمز إعادة تعيين كلمة المرور', 'أكّد بريدك الإلكتروني', 'أكّد بريدك الجديد'],
  ur: ['پاس ورڈ ری سیٹ کوڈ', 'ای میل کی تصدیق کریں', 'نئی ای میل کی تصدیق کریں'],
  hi: ['पासवर्ड रीसेट कोड', 'अपना ईमेल कन्फ़र्म करें', 'नया ईमेल कन्फ़र्म करें'],
  es: ['Your password reset code', 'Confirm your email', 'Confirm your new email'],
} as const;
const fill = (s: string) => s.replace('{{app}}', APP);

/** The newest email to this address (with this subject line): its subject and HTML. */
async function newest(email: string, since: number, subject?: string): Promise<{ subject: string; html: string }> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=5`);
    const list = (await res.json()) as { messages?: { ID: string; Created: string; Subject: string; To: { Address: string }[] }[] };
    // The search also finds an address that ends the same way (new-…).
    const found = list.messages?.find((m) => m.To.some((x) => x.Address === email) && (!subject || m.Subject === subject));
    if (found && new Date(found.Created).getTime() >= since - 2000) {
      const msg = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${found.ID}`)).json()) as { Subject: string; HTML: string };
      return { subject: msg.Subject, html: msg.HTML };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email for ${email}`);
}

for (const language of ['en', 'ar', 'ur', 'hi', 'es'] as const) {
  test(`sign-in emails in ${language === 'en' ? 'English when no language is saved' : language}`, async ({ mode }) => {
    const owner = await createOwner(mode);
    const { data: user } = await owner.client.auth.getUser();
    if (language !== 'en') {
      expect((await admin.auth.admin.updateUserById(user.user!.id, { user_metadata: { language } })).error).toBeNull();
    }
    const w = words[language].authEmail;

    let since = Date.now();
    expect((await owner.client.auth.resetPasswordForEmail(owner.email)).error).toBeNull();
    const reset = await newest(owner.email, since);
    expect(reset.subject).toBe(SUBJECTS[language][0]);
    expect(reset.html).toContain(`>${fill(w.reset.title)}</h1>`);
    expect(reset.html).toContain(`lang="${language}" dir="${language === 'ar' || language === 'ur' ? 'rtl' : 'ltr'}"`);
    expect(await latestCode(owner.email)).toMatch(/^\d{6,10}$/); // the code still reads

    await new Promise((r) => setTimeout(r, 1_500)); // one email a second per address (config.toml max_frequency)
    since = Date.now();
    expect((await owner.client.auth.signInWithOtp({ email: owner.email, options: { shouldCreateUser: false } })).error).toBeNull();
    const confirm = await newest(owner.email, since);
    expect(confirm.subject).toBe(SUBJECTS[language][1]);
    expect(confirm.html).toContain(`>${w.confirm.button}</a>`);
    expect(confirm.html).toMatch(/href="[^"]*\/auth\/v1\/verify[^"]*"/);

    // A changed address in Profile: the old and the new address both get it, with the new one in it.
    await new Promise((r) => setTimeout(r, 1_500));
    since = Date.now();
    const next = `new-${owner.email}`;
    expect((await owner.client.auth.updateUser({ email: next })).error).toBeNull();
    for (const address of [next, owner.email]) {
      const change = await newest(address, since, SUBJECTS[language][2]);
      expect(change.html).toContain(`>${w.change.button}</a>`);
      expect(change.html).toContain(next);
      expect(change.html).toMatch(/href="[^"]*\/auth\/v1\/verify[^"]*"/);
    }
  });
}
