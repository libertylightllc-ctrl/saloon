// A card request that was turned away (Owner Console fixes, 26 Dec 2026): why, and who called as far as the request itself
// says. Without a signature it did not come from Creem; with a wrong one something may be set up wrong. No secret, no
// signature and no address is kept, and nothing of what was sent: from it comes only one of the three fixed texts below.
export type Refused = 'no_signature' | 'wrong_signature';

export function refusedRequest(given: string, userAgent: string | null, raw: string) {
  const refused: Refused = given ? 'wrong_signature' : 'no_signature';
  let mode: unknown;
  try {
    mode = (JSON.parse(raw) as { object?: { mode?: unknown } } | null)?.object?.mode;
  } catch {
    // Not even a notice.
  }
  const says =
    mode === 'prod' || mode === 'live' ? 'says live' : mode === 'test' ? 'says test' : 'says neither test nor live';
  return {
    refused,
    detail: given ? 'Refused: the signature did not match' : 'Refused: no signature',
    source: `${(userAgent ?? '').trim().slice(0, 120) || 'no name given'} · ${says}`,
  };
}
