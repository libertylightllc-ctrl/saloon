// The company at the bottom of every email the app sends (still-open brief of 29 Nov 2026, Part 1.2): the legal name
// and address from Console → Settings → Company, the Arabic ones in an Arabic email when they are set; nothing while
// no name is set. Replies go to the support email from the same form, else the usual address. No imports, so the
// app's tests can check it too (companyFooter.test.ts).

export interface EmailCompany {
  company_name?: string | null;
  company_name_ar?: string | null;
  company_address?: string | null;
  company_address_ar?: string | null;
  support_email?: string | null;
}

const clean = (v?: string | null) => (v ?? '').trim();

/** "—", the name and the address, each on its own line; '' while no name is set. */
export function companyFooter(c: EmailCompany | null | undefined, language = 'en'): string {
  if (!c) return '';
  const arabic = language === 'ar';
  const name = (arabic && clean(c.company_name_ar)) || clean(c.company_name);
  if (!name) return '';
  const address = (arabic && clean(c.company_address_ar)) || clean(c.company_address);
  return ['—', name, ...(address ? [address] : [])].join('\n');
}

/** The email's text with the company under it, after a blank line. */
export function withCompany(text: string, c: EmailCompany | null | undefined, language = 'en'): string {
  const footer = companyFooter(c, language);
  return footer ? `${text}\n\n${footer}` : text;
}

/** Where replies go: the support email when one is set, else `fallback`. */
export function replyAddress(c: EmailCompany | null | undefined, fallback: string): string {
  return clean(c?.support_email) || fallback;
}
