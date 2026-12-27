/** Where signing out leads in a browser and from the Home Screen (the pages themselves: e2e/131-sign-out.spec.ts). */
const mockWhere = { standalone: false };
jest.mock('@/features/webPush/webPush', () => ({ isStandalone: () => mockWhere.standalone }));

type Module = typeof import('./afterSignOut');
const replace = jest.fn();
let stored: Record<string, string> = {};
const saved = { window: globalThis.window, document: globalThis.document };

/** The module as a page opened at `path` has it, on `os`. */
function openedAt(path: string, { os = 'web', onLine = true } = {}): Module {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      location: { pathname: path, replace },
      navigator: { onLine },
      sessionStorage: { getItem: (k: string) => stored[k] ?? null, setItem: (k: string, v: string) => void (stored[k] = v) },
    },
  });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { cookie: '' } });
  let loaded!: Module;
  jest.isolateModules(() => {
    jest.doMock('react-native', () => ({ Platform: { OS: os } }));
    // Read again for each page opened.
    loaded = require('./afterSignOut') as Module;
  });
  return loaded;
}

beforeEach(() => {
  mockWhere.standalone = false;
  stored = {};
  replace.mockReset();
});
afterAll(() => {
  Object.defineProperty(globalThis, 'window', { configurable: true, value: saved.window });
  Object.defineProperty(globalThis, 'document', { configurable: true, value: saved.document });
});

it.each([['en', '/'], ['ar', '/ar'], ['ur', '/ur'], ['pt', '/pt']])('the website in %s is at %s, with the "signed in here" cookie cleared first', async (language, home) => {
  expect(await openedAt('/more').leaveForWebsite(language)).toBe(true);
  expect(replace.mock.calls).toEqual([[home]]);
  expect(document.cookie).toMatch(/^sq_in=; path=\/; max-age=0/);
});

it('waits until the server knows this device signed out, so the page load cannot cut that off', async () => {
  const m = openedAt('/more');
  let told!: () => void;
  m.finishBeforeLeaving(new Promise<void>((done) => (told = done)));
  const left = m.leaveForWebsite('en');
  await new Promise((r) => setTimeout(r, 20));
  expect(replace).not.toHaveBeenCalled();
  told();
  expect(await left).toBe(true);
  expect(replace).toHaveBeenCalledTimes(1);
});

it('stays (the sign-in) from the Home Screen, in the phone apps and without internet', async () => {
  mockWhere.standalone = true;
  expect(await openedAt('/more').leaveForWebsite('en')).toBe(false);
  mockWhere.standalone = false;
  expect(await openedAt('/more', { os: 'ios' }).leaveForWebsite('en')).toBe(false);
  expect(await openedAt('/more', { onLine: false }).leaveForWebsite('en')).toBe(false);
  expect(replace).not.toHaveBeenCalled();
});

it('does not loop where the website\'s address answers with the app', async () => {
  expect(await openedAt('/').leaveForWebsite('en')).toBe(true);
  expect(await openedAt('/').leaveForWebsite('en')).toBe(false); // the app again, at once
  expect(await openedAt('/more').leaveForWebsite('en')).toBe(true); // Back to a page of the app, then out again
  stored['sq.leftForSite'] = String(Date.now() - 60_000);
  expect(await openedAt('/').leaveForWebsite('en')).toBe(true); // a later visit
});
