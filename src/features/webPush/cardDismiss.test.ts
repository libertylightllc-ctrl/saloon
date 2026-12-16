/** The Home alerts card's Not Now: hidden for 7 days on this device, then back (Web Push brief, 16 Dec 2026). */
import { CARD_BACK_AFTER_MS, cardHidden, readDismissed, writeDismissed } from './cardDismiss';

const DAY = 24 * 60 * 60 * 1000;
const now = Date.UTC(2026, 11, 16, 9, 0);

it('stays hidden for 7 days after Not Now, then comes back', () => {
  expect(CARD_BACK_AFTER_MS).toBe(7 * DAY);
  expect(cardHidden(null, now)).toBe(false);
  expect(cardHidden(now, now)).toBe(true);
  expect(cardHidden(now - 6 * DAY, now)).toBe(true);
  expect(cardHidden(now - 7 * DAY + 1, now)).toBe(true);
  expect(cardHidden(now - 7 * DAY, now)).toBe(false);
});

it('remembers Not Now per person on this device', () => {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  try {
    expect(readDismissed('m-1')).toBeNull();
    writeDismissed('m-1', now);
    expect(readDismissed('m-1')).toBe(now);
    expect(readDismissed('m-2')).toBeNull();
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
  }
});

it('a browser that refuses storage still works (the card shows again next time)', () => {
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() {
      throw new Error('SecurityError');
    },
  });
  try {
    expect(readDismissed('m-1')).toBeNull();
    expect(() => writeDismissed('m-1', now)).not.toThrow();
  } finally {
    Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
  }
});
