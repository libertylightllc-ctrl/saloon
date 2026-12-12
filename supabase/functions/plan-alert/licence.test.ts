/**
 * The company licence reminder (still-open brief of 29 Nov 2026, Part 1.3): the date, how many days are left (or that
 * it has passed) and where to change it. A made-up company.
 */
import { licenceMessage, type LicenceReminder } from './licence';

const base: LicenceReminder = {
  expires_on: '2027-06-30',
  days_left: 30,
  company_name: 'Cedar Labs FZ-LLC',
  licence_number: 'CL-0001',
  admin_emails: ['owner@example.com'],
};

it('says when it expires, in how many days, and links to the form', () => {
  const { subject, text, button } = licenceMessage(base, 'https://www.saloqo.com');
  expect(subject).toBe('Company licence expires in 30 days (30 Jun 2027)');
  expect(button).toEqual({ label: 'Change the licence date', url: 'https://www.saloqo.com/console?tab=settings' });
  expect(text.split('\n')).toEqual([
    "Cedar Labs FZ-LLC's trade licence (licence no. CL-0001) expires on 30 Jun 2027, in 30 days.",
    '',
    'Renew it, then change the date in Console → Settings → Company:',
    'https://www.saloqo.com/console?tab=settings',
  ]);
});

it('counts one day as one, says today on the day, and says expired once it has passed', () => {
  expect(licenceMessage({ ...base, days_left: 1 }, 'x').subject).toBe('Company licence expires in 1 day (30 Jun 2027)');
  expect(licenceMessage({ ...base, days_left: 0 }, 'x').text).toMatch(/expires today, 30 Jun 2027\./);
  const past = licenceMessage({ ...base, days_left: -3 }, 'x');
  expect(past.subject).toBe('Company licence expired on 30 Jun 2027');
  expect(past.text).toMatch(/expired on 30 Jun 2027\./);
});

it('still reads well without a name or number', () => {
  expect(licenceMessage({ ...base, company_name: null, licence_number: '' }, 'x').text.split('\n')[0]).toBe(
    "The company's trade licence expires on 30 Jun 2027, in 30 days.",
  );
});
