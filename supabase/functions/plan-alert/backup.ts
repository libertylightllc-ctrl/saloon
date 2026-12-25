// "No backup last night" (backups plan of 25 Dec 2026): one email a day to every platform owner while 26 hours have
// passed without a copy (claim_backup_alert). English, as the console. No imports, so the app's tests can check it too
// (backup.test.ts).

export interface BackupAlert {
  last_copy_at: string;
  admin_emails: string[] | null;
}

/** "25 Dec 2026, 02:31", Dubai's time. */
function when(iso: string): string {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dubai',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(new Date(iso))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute}`;
}

export function backupMessage(a: BackupAlert, now: Date) {
  const hours = Math.floor((now.getTime() - new Date(a.last_copy_at).getTime()) / 3_600_000);
  return {
    subject: `No backup for ${hours} hours`,
    text: [
      `The last daily copy of Saloqo's data is from ${when(a.last_copy_at)} (Dubai time), ${hours} hours ago.`,
      '',
      'Open the private backup store on GitHub, then Actions, and look at the last run. Run it again from there.',
      'You get this email once a day until a new copy is there.',
    ].join('\n'),
  };
}
