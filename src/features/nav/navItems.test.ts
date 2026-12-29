import { renderHook } from '@testing-library/react-native';

import type { BranchRules, Role } from '@/lib/permissions';

import type { NavItem } from './navItems';
import { activeKey, moreGroups, useBusinessRows, useNavSections } from './navItems';

let mockWorkspace: { role: Role; rules: Partial<BranchRules>; employeeId: string | null; branch: object } = {
  role: 'owner',
  rules: {},
  employeeId: null,
  branch: { settings: {} },
};
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => mockWorkspace }));
jest.mock('@/features/plan/api', () => ({ useIsPlatformAdmin: () => ({ data: false }) }));
let mockLocked: string[] = [];
jest.mock('@/features/plan/locks', () => ({ useLocked: () => (f: string) => mockLocked.includes(f) }));
jest.mock('@/features/console/consoleAlertsApi', () => ({ useConsoleNews: () => 0 }));
jest.mock('@/features/console/pilotApplications', () => ({ useNewPilotApplications: () => 0 }));
jest.mock('@/features/console/importsApi', () => ({ useWaitingImports: () => 0 }));
jest.mock('@/features/support/adminApi', () => ({ useSupportWaiting: () => 0 }));
jest.mock('react-i18next', () => ({ useTranslation: () => ({ t: (key: string) => key }) }));

const items: NavItem[] = [
  { key: 'index', icon: 'home', href: '/', label: 'Home' },
  { key: 'queue', icon: 'users', href: '/queue', label: 'Queue' },
  { key: 'sales', icon: 'receipt', href: '/sales', label: 'Sales' },
  { key: 'sale', icon: 'receipt', href: '/sale', label: 'Quick Sale' },
  { key: 'branch', icon: 'store', href: '/settings/branch', label: 'Branch' },
];

describe('activeKey', () => {
  it('lights the page on screen, including its sub-pages', () => {
    expect(activeKey('/', items)).toBe('index');
    expect(activeKey('/queue', items)).toBe('queue');
    expect(activeKey('/sales/42', items)).toBe('sales');
    expect(activeKey('/sale', items)).toBe('sale');
    expect(activeKey('/settings/branch', items)).toBe('branch');
  });

  it('lights nothing for a page that is not in the list', () => {
    expect(activeKey('/settings/backup', items)).toBeNull();
    expect(activeKey('/salesman', items)).toBeNull();
  });
});

/** Release 3.1 Part A: "Customers & Loyalty" after Business, on the phone (More) and the computer (sidebar). */
describe('Customers & Loyalty', () => {
  const as = async (role: Role, rules: Partial<BranchRules> = {}, branch: object = { settings: {} }) => {
    mockWorkspace = { role, rules, employeeId: role === 'staff' ? 'e-1' : null, branch };
    const sections = (await renderHook(() => useNavSections())).result.current;
    const rows = (await renderHook(() => useBusinessRows())).result.current;
    return { sections, rows };
  };
  const keysOf = (list: { key: string }[]) => list.map((i) => i.key);

  it('gives the owner the four rows in their own sidebar section, after Business and before Settings', async () => {
    const { sections, rows } = await as('owner');
    expect(keysOf(sections)).toEqual([
      'today',
      'money',
      'business',
      'customersLoyalty',
      'settings',
    ]);
    const group = sections.find((s) => s.key === 'customersLoyalty')!;
    expect(group.title).toBe('more.customersLoyalty');
    expect(keysOf(group.items)).toEqual(['packages', 'memberships', 'loyalty', 'giftCards']);
    expect(group.items.find((i) => i.key === 'giftCards')).toMatchObject({
      href: '/gift-cards',
      label: 'more.rows.giftCards',
    });
    expect(keysOf(sections.find((s) => s.key === 'settings')!.items)).not.toEqual(
      expect.arrayContaining(['packages']),
    );
    // More: the same four rows among the customers' tiles; the set-up pages on Settings.
    const groups = moreGroups(rows);
    expect(keysOf(groups.customers)).toEqual(['giftCards', 'memberships', 'packages', 'loyalty', 'waitlist']);
    expect(keysOf(groups.money)).toEqual(['sales', 'expenses', 'cashClosing', 'reports', 'purchases', 'accounts', 'payroll', 'commission', 'approvals']);
    expect(keysOf(groups.settings)).toEqual(expect.arrayContaining(['branch', 'plan']));
  });

  it('gives Gift Cards to everyone who sells, and the set-up pages to the owner only', async () => {
    expect(keysOf(moreGroups((await as('manager')).rows).customers)).toEqual(['giftCards', 'waitlist']);
    expect(keysOf(moreGroups((await as('cashier')).rows).customers)).toEqual(['giftCards', 'waitlist']);
    expect(keysOf(moreGroups((await as('staff', { staffCanSell: true })).rows).customers)).toEqual(['myClients', 'giftCards']);
  });

  it('shows Home Visits while the branch does them, and the Home Service page to the owner', async () => {
    const on = { settings: { home_service: true } };
    for (const role of ['owner', 'manager', 'cashier', 'staff'] as const) {
      expect(keysOf((await as(role, {}, on)).rows)).toContain('homeVisits');
      expect(keysOf((await as(role)).rows)).not.toContain('homeVisits');
      expect(keysOf((await as(role)).rows).includes('homeService')).toBe(role === 'owner');
    }
    expect(keysOf((await as('accountant', {}, on)).rows)).not.toContain('homeVisits');
  });

  it('offers Bring Your Data to the owner only', async () => {
    for (const role of ['owner', 'manager', 'cashier', 'staff', 'accountant'] as const) expect(keysOf((await as(role)).rows).includes('bringData')).toBe(role === 'owner');
  });

  it('has no group for those who do not sell', async () => {
    for (const [role, rules] of [
      ['staff', { staffCanSell: false }],
      ['accountant', {}],
    ] as const) {
      const { sections, rows } = await as(role, rules);
      expect(keysOf(sections)).not.toContain('customersLoyalty');
      expect(keysOf(rows)).not.toContain('giftCards');
    }
  });

  // Nothing may disappear (owner, 29 Dec 2026): each login finds every one of its pages on More, once.
  it('puts every row of every login in exactly one group, and settings only with the owner', async () => {
    for (const role of ['owner', 'manager', 'cashier', 'staff', 'accountant'] as const) {
      for (const branch of [{ settings: {} }, { mode: 'pets', settings: { home_service: true } }]) {
        const { rows } = await as(role, { staffCanSell: true }, branch);
        const groups = moreGroups(rows);
        expect(Object.values(groups).flat().map((r) => r.key).sort()).toEqual(keysOf(rows).sort());
        expect(groups.settings.length > 0).toBe(role === 'owner');
      }
    }
  });
});

/** Starter (22 Dec 2026): locked pages stay in the menu, marked; Inventory becomes the simple product list. */
describe('what Starter does not include', () => {
  afterEach(() => {
    mockLocked = [];
  });

  it('keeps every row, marks the locked ones and calls Inventory "Products"', async () => {
    mockWorkspace = { role: 'owner', rules: {}, employeeId: null, branch: { settings: {} } };
    const before = (await renderHook(() => useBusinessRows())).result.current;
    expect(before.some((r) => r.locked)).toBe(false);
    mockLocked = ['stock', 'payroll', 'packages', 'gift_cards'];
    const rows = (await renderHook(() => useBusinessRows())).result.current;
    expect(rows.map((r) => r.key)).toEqual(before.map((r) => r.key));
    expect(rows.filter((r) => r.locked).map((r) => r.key)).toEqual(['purchases', 'payroll', 'packages', 'giftCards']);
    expect(rows.find((r) => r.key === 'inventory')).toMatchObject({ label: 'sale.products', locked: false });
  });
});
