/**
 * The web has no push (usePush.ts is the phones'). Kept apart so the website does not download and start the phone's
 * device and push libraries (speed project, 13 Dec 2026).
 */
export function usePush(_businessId: string): void {}
