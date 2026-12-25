/**
 * When the page may reload itself for a new version. Only on screens that are a list or an overview, with nothing else
 * open under or over them: a form that is filled by tapping (a booking, a stock count) leaves no trace in a text box, so
 * every screen not named here counts as "in the middle of something" and only shows the bar.
 */
interface NavState {
  type?: string;
  index?: number;
  routes: readonly { name: string; state?: unknown; params?: object }[];
}

const CALM = new Set([
  '',
  'queue',
  'sale',
  'customers',
  'more',
  'pay',
  'accounts-tab',
  'closing-tab',
  'reports-tab',
  'accounts',
  'customers/mine',
  'deliveries',
  'expenses',
  'home-visits',
  'inventory',
  'notifications',
  'purchases',
  'reports',
  'sales',
  'services',
  'staff',
  'sign-in',
]);

/** The customer's own pages (booking link, visit card, gift card, receipt): no bar and no reload there. */
const CUSTOMER_PAGE = /^\/(b|booking|card|gift|r|report-card)\//;
export const isCustomerPage = (path: string): boolean => CUSTOMER_PAGE.test(path);

/** Named for a page group whose own page is not known yet: the app is still starting, and that is never calm. */
const STARTING = '(starting)';

/** Every screen that is open: all of a stack (a form stays under the page opened over it), the chosen tab of the tabs. */
export function openScreens(state: NavState, above: string[] = []): string[] {
  const routes = state.type === 'tab' ? [state.routes[state.index ?? 0]!] : state.routes;
  return routes.flatMap((r) => {
    const names = [...above, ...r.name.split('/')];
    if (r.state) return openScreens(r.state as NavState, names);
    if (/^\(.*\)$/.test(r.name) || r.name === '__root' || (r.params && 'screen' in r.params)) return [STARTING];
    return [names.filter((n) => n && n !== 'index' && n !== '__root' && !/^\(.*\)$/.test(n)).join('/')];
  });
}

/** The address too: while the app starts, the router can name a page that is not the one being opened. */
export const allCalm = (state: NavState | undefined, path: string): boolean =>
  Boolean(state) && CALM.has(path.replace(/^\//, '')) && openScreens(state!).every((s) => CALM.has(s));

/** Nobody has touched the page for this long: a reload never lands under a finger. */
export const IDLE_MS = 10_000;

export interface Moment {
  calmScreens: boolean;
  /** A sale or a count in progress (hold.ts). */
  held: boolean;
  /** The cursor is in a text box, or one that was typed in still has text. */
  typing: boolean;
  /** A sheet or dialog is open. */
  dialog: boolean;
  /** Something is being saved. */
  saving: boolean;
  idleMs: number;
}

/** 'reload' now, 'wait' a little (saving, or just touched), or 'ask' with the bar. */
export function decide(m: Moment): 'reload' | 'wait' | 'ask' {
  if (!m.calmScreens || m.held || m.typing || m.dialog) return 'ask';
  return m.saving || m.idleMs < IDLE_MS ? 'wait' : 'reload';
}
