// A card request that was turned away (Owner Console fixes, 26 Dec 2026): why, and who called as far as the request itself
// says. Without a signature it did not come from Creem, so it is safe, unless it says "live" (the owner, 27 Dec 2026): that
// one stays a problem in System health, as one with a wrong signature does. No secret, no signature and no address is
// kept, and nothing of what was sent: from it comes only one of the three fixed texts below.
/** wrong_signature: a problem (also "live" without any signature). no_signature: refused, safe. */
export type Refused = 'no_signature' | 'wrong_signature';

export function refusedRequest(given: string, userAgent: string | null, raw: string) {
  let mode: unknown;
  try {
    mode = (JSON.parse(raw) as { object?: { mode?: unknown } } | null)?.object?.mode;
  } catch {
    // Not even a notice.
  }
  const m = typeof mode === 'string' ? mode.trim().toLowerCase() : '';
  const live = m === 'prod' || m === 'live';
  const says = live ? 'says live' : m === 'test' ? 'says test' : 'says neither test nor live';
  const refused: Refused = given || live ? 'wrong_signature' : 'no_signature';
  return {
    refused,
    detail: given
      ? 'Refused: the signature did not match'
      : live
        ? 'Refused: it says live but has no signature'
        : 'Refused: no signature',
    source: `${(userAgent ?? '').trim().slice(0, 120) || 'no name given'} · ${says}`,
  };
}
