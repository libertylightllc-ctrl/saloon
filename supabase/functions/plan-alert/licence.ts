// The company licence reminder (still-open brief of 29 Nov 2026, Part 1.3): one email to every platform owner from
// 30 days before the licence date in Console → Settings → Company (claim_licence_reminder, once per date). English, as
// the console; the link to the form is also the HTML email's button. No imports, so the app's tests can check it too
// (licence.test.ts).

export interface LicenceReminder {
  expires_on: string;
  /** From Dubai's date today; below 0 once it has passed. */
  days_left: number;
  company_name: string | null;
  licence_number: string | null;
  admin_emails: string[] | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "30 Jun 2027", as the console shows dates. */
function day(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

export function licenceMessage(r: LicenceReminder, site: string) {
  const date = day(r.expires_on);
  const name = r.company_name?.trim() || 'The company';
  const number = r.licence_number?.trim() ? ` (licence no. ${r.licence_number.trim()})` : '';
  const n = r.days_left;
  const when =
    n < 0 ? `expired on ${date}` : n === 0 ? `expires today, ${date}` : `expires on ${date}, in ${n} ${n === 1 ? 'day' : 'days'}`;
  const settings = `${site}/console?tab=settings`;
  const lines = [
    `${name}'s trade licence${number} ${when}.`,
    '',
    'Renew it, then change the date in Console → Settings → Company:',
    settings,
  ];
  const subject = n < 0 ? `Company licence expired on ${date}` : n === 0 ? `Company licence expires today` : `Company licence expires in ${n} ${n === 1 ? 'day' : 'days'} (${date})`;
  return { subject, text: lines.join('\n'), button: { label: 'Change the licence date', url: settings } };
}
