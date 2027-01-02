/**
 * What each person chose on this device (owner, 2 Jan 2027): true after Turn On, false after Turn Off. Signing out keeps
 * it, so the same person finds their alerts on again when they come back; somebody else who signs in finds only their own.
 */
const PEOPLE_KEY = 'sq_web_push_people';
export function people(): Record<string, boolean> {
  try {
    return JSON.parse(window.localStorage.getItem(PEOPLE_KEY) ?? '{}') as Record<string, boolean>;
  } catch {
    return {};
  }
}
export const choice = (who: string | null): boolean | undefined => (who ? people()[who] : undefined);
export function choose(who: string | null, on: boolean | null) {
  if (!who) return;
  const { [who]: _old, ...others } = people();
  try {
    window.localStorage.setItem(PEOPLE_KEY, JSON.stringify(on === null ? others : { ...others, [who]: on }));
  } catch {
    // Without storage they turn their alerts on again themselves.
  }
}
