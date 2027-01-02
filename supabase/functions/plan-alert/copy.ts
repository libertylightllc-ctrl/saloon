// Warnings about the nightly locked copy (owner, 2 Jan 2027; migration 257, claim_copy_warnings): no good copy, the
// store's key ends soon, the database is filling up. To every platform owner. English, as the console; no data, no name
// of the store. No imports, so the app's tests can check it too (copy.test.ts).

export interface CopyWarning {
  kind: 'missed' | 'key' | 'space';
  data: { last_good: string | null; since: string; why: string | null; key_ends_on: string | null; mb: number };
  admin_emails: string[] | null;
}

/** "5 Jan 2027, 5:15 AM", Dubai's time. */
function when(iso: string): string {
  const p = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Dubai', ...o }).format(new Date(iso));
  return `${p({ day: 'numeric' })} ${p({ month: 'short' })} ${p({ year: 'numeric' })}, ${p({ hour: 'numeric', minute: '2-digit' }).replace(/\s/g, ' ')}`;
}

const day = (d: string) => when(`${d}T08:00:00Z`).split(',')[0]!;

export function copyMessage(w: CopyWarning): { subject: string; text: string } {
  const d = w.data;
  if (w.kind === 'key')
    return {
      subject: `The key for the nightly copies ends on ${day(d.key_ends_on!)}`,
      text: [
        `The key that saves the nightly copies ends on ${day(d.key_ends_on!)}. After that day no copy can be saved.`,
        '',
        'Make a new key for the private store, put it into Supabase, and save its last day in the Console: Overview, "Nightly Copy".',
      ].join('\n'),
    };
  if (w.kind === 'space')
    return {
      subject: `The database holds ${d.mb} MB`,
      text: [
        `Saloqo's database holds ${d.mb} MB, the nightly copy's parts included. The Free plan ends at 500 MB.`,
        '',
        'Nothing is broken. It is time to plan the next step. You get this email once a week from 200 MB on.',
      ].join('\n'),
    };
  return {
    subject: 'No good nightly copy',
    text: [
      d.last_good ? `The last good copy of Saloqo's data is from ${when(d.last_good)} (Dubai time).` : `There is no good copy yet. The nightly copy was switched on ${when(d.since)} (Dubai time).`,
      ...(d.why ? [`What went wrong last: ${d.why}.`] : []),
      '',
      'The app works as always, and the older copies are still there. Look in the Console: Overview, "Nightly Copy".',
      'You get this email once a day until a good copy is there.',
    ].join('\n'),
  };
}
