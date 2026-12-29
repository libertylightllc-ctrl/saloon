/** A long full name leaves only the first name in the greeting, so it stays within two lines (owner, 29 Dec 2026). */
export function greetingName(name: string): string {
  const full = name.trim().replace(/\s+/g, ' ');
  return full.length > 16 ? full.split(' ')[0]! : full;
}
