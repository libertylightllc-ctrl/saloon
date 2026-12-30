// "Your Console login was changed" (owner, 30 Dec 2026): to the login's own inbox when its password, authenticator app or backup
// codes change. Several changes at the same moment go in one email. No code and no key is ever in it.
export interface LoginEvent {
  id: string;
  what: string;
  at: string;
  email: string;
}

const WHAT: Record<string, string> = {
  password_changed: 'The password was changed.',
  authenticator_added: 'An authenticator app was connected.',
  authenticator_changed: 'A new authenticator app was connected. The old one no longer works.',
  authenticator_removed: 'The authenticator app was removed.',
  backup_code_used: 'A backup code was used to sign in. It cannot be used again.',
  codes_wrong: 'Five wrong codes were typed after your password. No code is accepted for an hour.',
  backup_codes_made: 'New backup codes were made. The old ones no longer work.',
};

function when(at: string): string {
  const part = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Dubai', ...options }).format(new Date(at));
  const [hour = 0, minute = 0] = part({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).split(':').map(Number);
  return `${part({ day: 'numeric', month: 'short', year: 'numeric' })}, ${hour % 12 || 12}:${String(minute).padStart(2, '0')} ${hour < 12 ? 'AM' : 'PM'}`;
}

/** The events of one inbox together. */
export function byInbox(events: LoginEvent[]): LoginEvent[][] {
  const all = new Map<string, LoginEvent[]>();
  for (const e of events) all.set(e.email, [...(all.get(e.email) ?? []), e]);
  return [...all.values()];
}

export function loginMessage(events: LoginEvent[]): { subject: string; text: string } {
  return {
    subject: events.every((e) => e.what === 'codes_wrong') ? 'Wrong codes at your Saloqo Console login' : 'Your Saloqo Console login was changed',
    text: [
      ...events.map((e) => `${WHAT[e.what] ?? e.what} ${when(e.at)} (Dubai time)`),
      '',
      'Was this you? Then there is nothing to do.',
      '',
      'If it was not you: open console.saloqo.com, sign in and change your password at once. Every other device is then signed out. If you cannot sign in, use your written steps "The Way Back" in Supabase.',
    ].join('\n'),
  };
}
