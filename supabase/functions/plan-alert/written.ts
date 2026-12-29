// An email a platform owner wrote to a salon owner in the Console (owner, 29 Dec 2026, migration 246): their own words, sent as they
// are. No imports, so the app's tests can check it (written.test.ts).
export interface WrittenEmail {
  id: string;
  to_email: string;
  subject: string;
  body: string;
  language: string;
}

export const writtenMessage = (e: WrittenEmail): { subject: string; text: string } => ({ subject: e.subject, text: e.body });

/** The email service took it; refused it for good (nothing changes by asking again); or was busy or away, so it waits. */
export function writtenOutcome(status: number): { outcome: 'handed' | 'refused' | 'again'; reason: string | null } {
  if (status >= 200 && status < 300) return { outcome: 'handed', reason: null };
  const again = status === 0 || status === 408 || status === 409 || status === 429 || status >= 500;
  return { outcome: again ? 'again' : 'refused', reason: status ? `answer_${status}` : 'not_reached' };
}
