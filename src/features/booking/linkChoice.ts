/**
 * Send Booking Link (Release 7 B-1): the booking page's link with services and a person already chosen, e.g.
 * saloqo.com/b/al-barsha?s=1a2b3c4d,5e6f7a8b&w=9c0d1e2f. Only the first 8 characters of each ID, so the link stays
 * short; no name and no phone number. What the page no longer offers is left out. Pure; tested.
 */
export interface LinkChoice {
  services: string[];
  staff: string | null;
}

const short = (id: string) => id.slice(0, 8);
const parts = (text: unknown) => (typeof text === 'string' ? text.split(',').filter((x) => /^[0-9a-f]{8}$/.test(x)).slice(0, 10) : []);

export function choiceQuery({ services, staff }: LinkChoice): string {
  const query = [services.length ? `s=${services.map(short).join(',')}` : null, staff ? `w=${short(staff)}` : null].filter(Boolean).join('&');
  return query ? `?${query}` : '';
}

/** What a link asks for, as far as this page still offers it. */
export function choiceFrom(params: { s?: unknown; w?: unknown }, page: { services: { id: string }[]; staff: { id: string }[] }): LinkChoice {
  const match = (codes: string[], all: { id: string }[]) => all.filter((x) => codes.includes(short(x.id))).map((x) => x.id);
  return { services: match(parts(params.s), page.services), staff: match(parts(params.w).slice(0, 1), page.staff)[0] ?? null };
}
