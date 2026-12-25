/**
 * What must never be cut off by a new version of the app: a screen with something in progress that no text box shows
 * (a sale's basket, a half-counted cash drawer) holds the update while it is so.
 */
import { useEffect } from 'react';

const holds = new Set<symbol>();

export const anythingHeld = (): boolean => holds.size > 0;

export function useHoldUpdate(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const mine = Symbol('hold');
    holds.add(mine);
    return () => {
      holds.delete(mine);
    };
  }, [active]);
}
