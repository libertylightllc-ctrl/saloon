/**
 * A mistyped email address (owner, 29 Dec 2026: an owner signed up with "@gami.com" and never got an email). It only asks: a real
 * address with an unusual ending can always stay. Only the big mail services are known here; every other address passes.
 */
const KNOWN = ['gmail.com', 'hotmail.com', 'outlook.com', 'yahoo.com', 'icloud.com', 'live.com'];
/** Real services with names close to those. */
const REAL = new Set(['mail.com', 'email.com', 'ymail.com', 'gmx.com', 'gmx.net', 'aol.com', 'me.com', 'mac.com', 'msn.com', 'live.co.uk', 'live.in', 'live.fr']);

/** How many letters are wrong, missing, too many or changed places. */
function steps(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i]![j] = Math.min(d[i]![j]!, d[i - 2]![j - 2]! + 1);
    }
  return d[a.length]![b.length]!;
}

/** The address it may have been meant to be, or null when it looks fine. */
export function meantEmail(typed: string): string | null {
  const email = typed.trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1) return null;
  const [name, host] = [email.slice(0, at), email.slice(at + 1)];
  if (!host || KNOWN.includes(host) || REAL.has(host)) return null;
  const dot = host.indexOf('.');
  const [service, ending] = dot < 0 ? [host, ''] : [host.slice(0, dot), host.slice(dot + 1)];
  for (const known of KNOWN) {
    const right = known.slice(0, known.indexOf('.'));
    // The service is right: only an ending that is close to "com" but no country's own ("yahoo.co.in" stays).
    if (service === right) {
      if (['', 'c', 'co', 'cm', 'om', 'con', 'cmo', 'ocm', 'vom', 'xom', 'comm', 'coom', 'cpm', 'cim', 'com.com'].includes(ending)) return `${name}@${known}`;
      continue;
    }
    if (ending !== 'com' && ending !== 'con' && ending !== 'co' && ending !== 'cm') continue;
    const wrong = steps(service, right);
    if (wrong === 1 && right.length >= 5) return `${name}@${known}`;
    if (wrong === 2 && right.length >= 5 && service[0] === right[0]) return `${name}@${known}`;
  }
  return null;
}
