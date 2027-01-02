// Warnings about the nightly locked copy (owner, 2 Jan 2027; migration 257, claim_copy_warnings): no good copy, the
// store's key ends soon, the database is filling up, a lot of traffic, an old copy that could not be deleted. To every
// platform owner. English, as the console; no data, no name of the store. No imports, so the app's tests can check it too
// (copy.test.ts).

export interface CopyWarning {
  kind: 'missed' | 'key' | 'space' | 'traffic' | 'old';
  data: { last_good: string | null; since: string; goes_on: string | null; why: string | null; key_ends_on: string | null; mb: number; top_mb: number; stop_mb: number; traffic_mb: number };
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
      subject: `The database reached ${d.top_mb} MB`,
      text: [
        `Saloqo's database holds ${d.mb} MB. Its highest size, for a moment during the nightly copy, was ${d.top_mb} MB. The Free plan ends at 500 MB.`,
        '',
        `Nothing is broken. It is time to plan the next step: a copy that could pass ${d.stop_mb} MB does not start. You get this email once a week from 200 MB on.`,
      ].join('\n'),
    };
  if (w.kind === 'traffic')
    return {
      subject: `The nightly copies used ${d.traffic_mb} MB of traffic`,
      text: [
        `In the last 30 days the nightly copies used about ${d.traffic_mb} MB of traffic. The Free plan has 5,000 MB a month for everything, the app included.`,
        '',
        'Nothing is broken. Look in Supabase under Usage how much the app uses. You get this email once a week from 2,500 MB on.',
      ].join('\n'),
    };
  if (w.kind === 'old')
    return {
      subject: 'An old copy could not be deleted',
      text: [
        'A nightly copy in the private store is older than 30 days and could not be deleted. The Privacy text promises at most 30 days.',
        '',
        "Look first if the store's key still works. Else delete the old copies in the store by hand. You get this email once a day until they are gone.",
      ].join('\n'),
    };
  return {
    subject: 'No good nightly copy',
    text: [
      d.last_good ? `The last good copy of Saloqo's data is from ${when(d.last_good)} (Dubai time).` : `There is no good copy yet. The nightly copy was switched on ${when(d.since)} (Dubai time).`,
      ...(d.why ? [`What went wrong last: ${d.why}.`] : []),
      ...(d.goes_on ? ['', `Your last good copy will be deleted on ${day(d.goes_on)}. Make a copy by hand before that: Console, Overview, "Nightly Copy", "Make A Copy Now".`] : []),
      '',
      d.goes_on ? 'The app works as always.' : 'The app works as always. Look in the Console: Overview, "Nightly Copy".',
      'You get this email once a day until a good copy is there.',
    ].join('\n'),
  };
}
