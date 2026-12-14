/**
 * Sign-in emails in the person's language (Batch 2, item 6, approved 14 Dec 2026): the password reset email and the
 * "Confirm your email" email, subject line included, in the language saved on the account; Arabic right to left;
 * no language saved: English as before. The emails come from supabase/templates (scripts/auth-emails.mjs).
 */
import ar from '../src/locales/ar.json';
import en from '../src/locales/en.json';
import hi from '../src/locales/hi.json';

import { admin, createOwner, latestCode } from './support/api';
import { MAILPIT_URL } from './support/env';
import { expect, test } from './support/fixtures';

const APP = 'Saloqo';
const words = { en, ar, hi } as const;
const fill = (s: string) => s.replace('{{app}}', APP);

/** The newest email to this address: its subject and HTML. */
async function newest(email: string, since: number): Promise<{ subject: string; html: string }> {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT_URL}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}&limit=1`);
    const list = (await res.json()) as { messages?: { ID: string; Created: string }[] };
    const found = list.messages?.[0];
    if (found && new Date(found.Created).getTime() >= since - 2000) {
      const msg = (await (await fetch(`${MAILPIT_URL}/api/v1/message/${found.ID}`)).json()) as { Subject: string; HTML: string };
      return { subject: msg.Subject, html: msg.HTML };
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`No email for ${email}`);
}

for (const language of ['en', 'ar', 'hi'] as const) {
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
    expect(reset.subject).toBe(w.reset.subject);
    expect(reset.html).toContain(`>${fill(w.reset.title)}</h1>`);
    expect(reset.html).toContain(`lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}"`);
    expect(await latestCode(owner.email)).toMatch(/^\d{6,10}$/); // the code still reads

    await new Promise((r) => setTimeout(r, 1_500)); // one email a second per address (config.toml max_frequency)
    since = Date.now();
    expect((await owner.client.auth.signInWithOtp({ email: owner.email, options: { shouldCreateUser: false } })).error).toBeNull();
    const confirm = await newest(owner.email, since);
    expect(confirm.subject).toBe(fill(w.confirm.title));
    expect(confirm.html).toContain(`>${w.confirm.button}</a>`);
    expect(confirm.html).toMatch(/href="[^"]*\/auth\/v1\/verify[^"]*"/);
  });
}
