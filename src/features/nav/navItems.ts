/**
 * Where people can go, by role: the tabs (phone bottom bar) and the business pages (More on a phone; the sidebar on a
 * computer, the rail on a tablet). One list, so the three never disagree.
 */
import type { Href } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { homeSettings } from '@/features/home/api';
import { useWaitingImports } from '@/features/console/importsApi';
import { useConsoleNews } from '@/features/console/consoleAlertsApi';
import { useNewPilotApplications } from '@/features/console/pilotApplications';
import { useIsPlatformAdmin, type LockedFeature } from '@/features/plan/api';
import { useLocked } from '@/features/plan/locks';
import { useSupportWaiting } from '@/features/support/adminApi';
import { can, levelOf, tabsFor, type TabKey } from '@/lib/permissions';
import type { IconName } from '@/ui';

export interface NavItem {
  key: string;
  icon: IconName;
  href: Href;
  label: string;
  /** Something waiting there (a red count); `label` is what a screen reader says. */
  badge?: { count: number; label: string };
  /** Not in the salon's plan: the row still opens, with "Part Of Advanced" on the page. */
  locked?: boolean;
}

/**
 * The counts on business rows, by row key: "Platform console" shows the pilot applications still New (owner's fix
 * list A1) and the support conversations waiting for a person (console brief, Part E2); platform owners only.
 */
export function useNavBadges(): Partial<Record<string, { count: number; label: string }>> {
  const { t } = useTranslation();
  const pilot = useNewPilotApplications();
  const waiting = useSupportWaiting();
  const files = useWaitingImports();
  const news = useConsoleNews();
  const labels = [
    ...(pilot > 0 ? [t('console.pilot.newCount', { count: pilot })] : []),
    ...(waiting > 0 ? [t('console.support.waitingCount', { count: waiting })] : []),
    ...(files > 0 ? [`${t('console.tabs.imports')}: ${files}`] : []),
    ...(news > 0 ? [t('console.alerts.bell', { count: news })] : []),
  ];
  return labels.length ? { admin: { count: pilot + waiting + files + news, label: labels.join(', ') } } : {};
}

/** customersLoyalty: "Customers & Loyalty" (Release 3.1 Part A), after Business on the phone and the computer alike. */
export type NavSectionKey = 'today' | 'money' | 'business' | 'customersLoyalty' | 'settings';

const TAB_ICONS: Record<TabKey, IconName> = {
  index: 'home',
  queue: 'users',
  sale: 'receipt',
  customers: 'contact',
  'closing-tab': 'banknote',
  pay: 'wallet',
  'reports-tab': 'chart',
  'accounts-tab': 'calculator',
  more: 'grid',
};

export function tabPath(key: TabKey): string {
  return key === 'index' ? '/' : `/${key}`;
}

/** The tab bar's items (label and icon) for every tab key. */
export function useTabItems(): Record<TabKey, { icon: IconName; label: string }> {
  const { t } = useTranslation();
  const { role, branch } = useWorkspace();
  return {
    index: { icon: TAB_ICONS.index, label: t('tabs.home') },
    // A stylist's queue is their own bookings (brief B8).
    queue: { icon: TAB_ICONS.queue, label: role === 'staff' ? t('tabs.myBookings') : t('tabs.queue') },
    sale: { icon: TAB_ICONS.sale, label: t('tabs.sale') },
    customers: { icon: TAB_ICONS.customers, label: t(branch.mode === 'pets' ? 'pets.parents' : 'tabs.customers') },
    'closing-tab': { icon: TAB_ICONS['closing-tab'], label: t('nav.short.cashClosing') },
    pay: { icon: TAB_ICONS.pay, label: t('tabs.pay') },
    'reports-tab': { icon: TAB_ICONS['reports-tab'], label: t('tabs.reportsTab') },
    'accounts-tab': { icon: TAB_ICONS['accounts-tab'], label: t('tabs.accountsTab') },
    more: { icon: TAB_ICONS.more, label: t('tabs.more') },
  };
}

/** A row's words, by login type where the brief names the page differently (B8). */
type RowLabel = `more.rows.${'waitlist' | 'petsDue' | 'vaccinations' | 'petSettings' | 'myClients' | 'services' | 'inventory' | 'stock' | 'sales' | 'mySales' | 'expenses' | 'pettyCash' | 'suppliersBills' | 'cashClosing' | 'accounts' | 'reports' | 'myReport' | 'approvals' | 'staff' | 'attendance' | 'leave' | 'leaveTypes' | 'packages' | 'memberships' | 'loyalty' | 'giftCards' | 'payroll' | 'commission' | 'compliance' | 'hygiene' | 'branch' | 'controls' | 'branches' | 'backup' | 'plan' | 'admin' | 'hours' | 'homeVisits' | 'homeService' | 'bringData'}`;

/** What a page needs from the salon's plan. */
const NEEDS: Partial<Record<string, LockedFeature>> = {
  inventory: 'stock',
  purchases: 'stock',
  accounts: 'accounting',
  payroll: 'payroll',
  attendance: 'attendance',
  leave: 'leave',
  leaveTypes: 'leave',
  compliance: 'licences',
  hygiene: 'licences',
  packages: 'packages',
  memberships: 'memberships',
  loyalty: 'loyalty',
  giftCards: 'gift_cards',
  waitlist: 'waitlist',
  homeService: 'home_service',
};

/** The business pages this person may open, in More's order, with the section the sidebar shows them in. */
export function useBusinessRows() {
  const { t } = useTranslation();
  const { branch, role, rules, employeeId } = useWorkspace();
  const home = homeSettings(branch).on;
  const pets = branch.mode === 'pets';
  const platformAdmin = useIsPlatformAdmin();
  const locked = useLocked();
  const floor = role === 'cashier' || role === 'staff';
  const rows: { key: string; icon: IconName; href: Href; show: boolean; section: NavSectionKey; label: RowLabel }[] = [
    // A stylist has no Customers tab: their own clients are here.
    { key: 'myClients', icon: 'contact', href: '/customers/mine', show: levelOf(role, 'viewCustomers') === 'own', section: 'business', label: 'more.rows.myClients' },
    { key: 'services', icon: 'scissors', href: '/services', show: can(role, 'viewServices'), section: 'business', label: 'more.rows.services' },
    { key: 'inventory', icon: 'boxes', href: '/inventory', show: can(role, 'viewInventory'), section: 'business', label: floor ? 'more.rows.stock' : 'more.rows.inventory' },
    { key: role === 'staff' ? 'mySales' : 'sales', icon: 'receipt', href: '/sales', show: can(role, 'viewSales', rules), section: 'money', label: role === 'staff' ? 'more.rows.mySales' : 'more.rows.sales' },
    // The front desk sees only the petty cash they paid from the drawer.
    { key: 'expenses', icon: 'coins', href: '/expenses', show: can(role, 'viewExpenses'), section: 'money', label: role === 'cashier' ? 'more.rows.pettyCash' : 'more.rows.expenses' },
    { key: 'purchases', icon: 'truck', href: '/purchases', show: can(role, 'viewPurchases'), section: 'money', label: 'more.rows.suppliersBills' },
    { key: 'cashClosing', icon: 'banknote', href: '/cash-closing', show: can(role, 'viewClosing'), section: 'money', label: 'more.rows.cashClosing' },
    { key: 'accounts', icon: 'calculator', href: '/accounts', show: can(role, 'viewAccounting'), section: 'money', label: 'more.rows.accounts' },
    { key: 'payroll', icon: 'wallet', href: '/payroll', show: can(role, 'runPayroll'), section: 'money', label: 'more.rows.payroll' },
    // Every plan. A stylist's own is on My Pay.
    { key: 'commission', icon: 'percent', href: '/commission', show: can(role, 'viewReports') && role !== 'staff', section: 'money', label: 'more.rows.commission' },
    // A stylist's Reports is their own line of staff sales and commission.
    { key: role === 'staff' ? 'myReport' : 'reports', icon: 'chart', href: '/reports', show: can(role, 'viewReports'), section: 'business', label: role === 'staff' ? 'more.rows.myReport' : 'more.rows.reports' },
    { key: 'approvals', icon: 'lock', href: '/approvals', show: can(role, 'viewApprovals'), section: 'business', label: 'more.rows.approvals' },
    { key: 'staff', icon: 'users', href: '/staff', show: can(role, 'viewStaff'), section: 'business', label: 'more.rows.staff' },
    { key: 'attendance', icon: 'clock', href: '/attendance', show: can(role, 'viewAttendance'), section: 'business', label: 'more.rows.attendance' },
    // Leave (Release 2): the owner and managers decide and add it; anyone with a staff record asks for their own.
    { key: 'leave', icon: 'calendar', href: '/leave', show: can(role, 'manageRoster') || Boolean(employeeId), section: 'business', label: 'more.rows.leave' },
    // Special Hours and breaks: everyone who sees the rota reads them; the owner and managers change them.
    { key: 'hours', icon: 'calendarClock', href: '/hours', show: can(role, 'viewRoster'), section: 'business', label: 'more.rows.hours' },
    // The day's home visits (Release 4), once the branch uses Home Service: a stylist's own, the front desk everyone's.
    { key: 'homeVisits', icon: 'navigation', href: '/home-visits', show: home && can(role, 'viewQueue'), section: 'business', label: 'more.rows.homeVisits' },
    // Who wants a day that is full (Release 7): those who see the whole queue and book.
    { key: 'waitlist', icon: 'hourglass', href: '/waitlist', show: can(role, 'book') && levelOf(role, 'viewQueue') === 'yes', section: 'business', label: 'more.rows.waitlist' },
    // Pet grooming (Release 6): who to remind this month.
    { key: 'petsDue', icon: 'bell', href: '/pets-due', show: pets && can(role, 'manageCustomers'), section: 'business', label: 'more.rows.petsDue' },
    { key: 'vaccinations', icon: 'syringe', href: '/vaccinations', show: pets && can(role, 'manageCustomers'), section: 'business', label: 'more.rows.vaccinations' },
    { key: 'compliance', icon: 'shield', href: '/compliance', show: can(role, 'viewCompliance'), section: 'business', label: 'more.rows.compliance' },
    // Those who sign the hygiene log but keep no records open the log on its own.
    { key: 'hygiene', icon: 'sparkles', href: { pathname: '/compliance', params: { tab: 'hygiene' } }, show: can(role, 'signHygiene') && !can(role, 'viewCompliance'), section: 'business', label: 'more.rows.hygiene' },
    { key: 'branch', icon: 'store', href: '/settings/branch', show: can(role, 'manageBranch'), section: 'settings', label: 'more.rows.branch' },
    { key: 'homeService', icon: 'home', href: '/settings/home-service', show: can(role, 'manageBranch'), section: 'settings', label: 'more.rows.homeService' },
    { key: 'petSettings', icon: 'paw', href: '/settings/pets', show: pets && can(role, 'manageServices'), section: 'settings', label: 'more.rows.petSettings' },
    { key: 'controls', icon: 'sliders', href: '/settings/controls', show: can(role, 'manageControls'), section: 'settings', label: 'more.rows.controls' },
    { key: 'leaveTypes', icon: 'calendarClock', href: '/settings/leave-types', show: can(role, 'manageStaff') && can(role, 'manageBranch'), section: 'settings', label: 'more.rows.leaveTypes' },
    // Customers & Loyalty (Release 3.1 Part A): packages, memberships and loyalty, which the owner sets up (Release 3),
    // and the gift cards, for everyone who sells (they can read them: gift_cards RLS is my_business_ids_can('sell')).
    { key: 'packages', icon: 'package', href: '/settings/packages', show: can(role, 'managePrepaid'), section: 'customersLoyalty', label: 'more.rows.packages' },
    { key: 'memberships', icon: 'repeat', href: '/settings/memberships', show: can(role, 'managePrepaid'), section: 'customersLoyalty', label: 'more.rows.memberships' },
    { key: 'loyalty', icon: 'star', href: '/settings/loyalty', show: can(role, 'managePrepaid'), section: 'customersLoyalty', label: 'more.rows.loyalty' },
    { key: 'giftCards', icon: 'creditCard', href: '/gift-cards', show: can(role, 'sell', rules), section: 'customersLoyalty', label: 'more.rows.giftCards' },
    { key: 'branches', icon: 'mapPin', href: '/settings/branches', show: can(role, 'manageBranch'), section: 'settings', label: 'more.rows.branches' },
    // Release 5: customers, services and bookings from another app, a file or the phone (the owner's).
    { key: 'bringData', icon: 'inbox', href: '/settings/bring-data', show: can(role, 'manageBranch'), section: 'settings', label: 'more.rows.bringData' },
    { key: 'backup', icon: 'archive', href: '/settings/backup', show: can(role, 'backup'), section: 'settings', label: 'more.rows.backup' },
    { key: 'plan', icon: 'creditCard', href: '/plan', show: can(role, 'viewPlan'), section: 'settings', label: 'more.rows.plan' },
    { key: 'admin', icon: 'building', href: '/console', show: platformAdmin.data === true, section: 'settings', label: 'more.rows.admin' },
  ];
  const shown = rows
    .filter((r) => r.show)
    .map((r) => {
      const needs = NEEDS[r.key];
      const isLocked = Boolean(needs && locked(needs));
      // Starter keeps a simple product list where Inventory was.
      if (r.key === 'inventory' && isLocked) return { ...r, label: t('sale.products'), locked: false };
      return { ...r, label: t(r.label as 'more.rows.myClients', { context: branch.mode }), locked: isLocked };
    });
  // The manager's Reports is not a phone tab (Closing is): it leads More.
  return role === 'manager' ? [...shown.filter((r) => r.key === 'reports'), ...shown.filter((r) => r.key !== 'reports')] : shown;
}

/** More's tiles, in the order of the owner's drawing (29 Dec 2026). A row named nowhere here lands under Salon. */
const MORE_ORDER = {
  money: ['sales', 'mySales', 'expenses', 'cashClosing', 'reports', 'myReport', 'purchases', 'accounts', 'payroll', 'commission', 'approvals'],
  team: ['staff', 'attendance', 'leave', 'hours'],
  salon: ['services', 'inventory', 'compliance', 'hygiene', 'homeVisits'],
  customers: ['myClients', 'giftCards', 'memberships', 'packages', 'loyalty', 'waitlist', 'petsDue', 'vaccinations'],
} as const;
export type MoreGroupKey = keyof typeof MORE_ORDER | 'settings';

/** More's groups: Money, Team, Salon and Customers as tiles, and the rows of the Settings page. Every row is in one. */
export function moreGroups<R extends { key: string; section: NavSectionKey }>(rows: R[]): Record<MoreGroupKey, R[]> {
  const pick = (keys: readonly string[]) => keys.flatMap((k) => rows.filter((r) => r.key === k && r.section !== 'settings'));
  const named = new Set<string>(Object.values(MORE_ORDER).flat());
  return {
    money: pick(MORE_ORDER.money),
    team: pick(MORE_ORDER.team),
    salon: [...pick(MORE_ORDER.salon), ...rows.filter((r) => r.section !== 'settings' && !named.has(r.key))],
    customers: pick(MORE_ORDER.customers),
    settings: rows.filter((r) => r.section === 'settings'),
  };
}

/**
 * The sidebar: the day's tabs first, then money, business, customers & loyalty and settings pages. A page that is
 * already a tab for this role (an accountant's Reports and Accounting) is listed once.
 */
export function useNavSections(): { key: NavSectionKey; title: string; items: NavItem[] }[] {
  const { t } = useTranslation();
  const { branch, role, rules } = useWorkspace();
  const tabItems = useTabItems();
  const rows = useBusinessRows();
  const badges = useNavBadges();
  const tabs = tabsFor(role, rules).filter((k) => k !== 'more');
  const duplicate = new Set<string>([
    ...(tabs.includes('reports-tab') ? ['reports'] : []),
    ...(tabs.includes('accounts-tab') ? ['accounts'] : []),
    ...(tabs.includes('closing-tab') ? ['cashClosing'] : []),
  ]);
  const today: NavItem[] = tabs.map((k) => ({ key: k, icon: tabItems[k].icon, href: tabPath(k) as Href, label: tabItems[k].label }));
  const section = (key: NavSectionKey): NavItem[] =>
    rows
      .filter((r) => r.section === key && !duplicate.has(r.key))
      .map((r) => ({ key: r.key, icon: r.icon, href: r.href, label: r.label, badge: badges[r.key], locked: r.locked }));
  return [
    { key: 'today' as const, title: t('nav.today'), items: today },
    { key: 'money' as const, title: t('nav.money'), items: section('money') },
    { key: 'business' as const, title: t('nav.business'), items: section('business') },
    { key: 'customersLoyalty' as const, title: t('more.customersLoyalty', { context: branch.mode }), items: section('customersLoyalty') },
    { key: 'settings' as const, title: t('nav.settings'), items: section('settings') },
  ].filter((s) => s.items.length > 0);
}

/** The item for the page on screen: the longest path that matches ("/sales/42" → Sales; "/" only for Home). */
export function activeKey(pathname: string, items: NavItem[]): string | null {
  let best: { key: string; length: number } | null = null;
  for (const item of items) {
    const path = typeof item.href === 'string' ? item.href : String(item.href.pathname);
    const hit = path === '/' ? pathname === '/' : pathname === path || pathname.startsWith(`${path}/`);
    if (hit && (!best || path.length > best.length)) best = { key: item.key, length: path.length };
  }
  return best?.key ?? null;
}
