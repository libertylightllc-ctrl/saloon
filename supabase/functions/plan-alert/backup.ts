// "No backup last night" (backups plan of 25 Dec 2026): one email a day to every platform owner while 26 hours have
// passed without a copy, or 48 hours since the backup user was set up without a first one (claim_backup_alert).
// English, as the console. No imports, so the app's tests can check it too (backup.test.ts).

export interface BackupAlert {
  /** Null: no copy has ever arrived. */
  last_copy_at: string | null;
  /** When the backup user got its first password. */
  set_up_at: string | null;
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

const WHAT_TO_DO = [
  'Open your private backup store on GitHub, then Actions, and look at the last run. Run it again from there.',
  'You get this email once a day until a new copy is there.',
];

export function backupMessage(a: BackupAlert, now: Date) {
  const since = a.last_copy_at ?? a.set_up_at ?? now.toISOString();
  const hours = Math.floor((now.getTime() - new Date(since).getTime()) / 3_600_000);
  if (!a.last_copy_at)
    return {
      subject: `No first backup after ${hours} hours`,
      text: [
        `The backup user was set up on ${when(since)} (Dubai time), ${hours} hours ago. No good copy of Saloqo's data has arrived since.`,
        '',
        ...WHAT_TO_DO,
      ].join('\n'),
    };
  return {
    subject: `No backup for ${hours} hours`,
    text: [
      `The last daily copy of Saloqo's data is from ${when(since)} (Dubai time), ${hours} hours ago.`,
      '',
      ...WHAT_TO_DO,
    ].join('\n'),
  };
}
