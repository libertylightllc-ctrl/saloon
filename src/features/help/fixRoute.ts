/**
 * Where "Go There" goes for a failing setup check (Help A to Z, Part 5): the screen that fixes it, taken from the
 * article that explains the fix, so its roles are that article's. "Nothing on sale" opens Packages, not Sale (Sale has
 * nothing to add yet).
 */
import type { Role } from '@/lib/permissions';

import type { SetupCheck } from '../../../supabase/functions/_shared/setupChecks';
import { helpArticle, HELP_ARTICLES } from './articles';

const FIXED_BY: Readonly<Record<SetupCheck, string>> = {
  services_none: 'add-service',
  service_no_price: 'change-price',
  staff_none: 'add-staff',
  staff_no_branch: 'staff-branches',
  staff_no_login: 'staff-login',
  hours_missing: 'opening-hours',
  booking_off: 'booking-page',
  tax_unconfirmed: 'tax',
  receipt_details: 'salon-details',
  opening_cash: 'opening-cash',
  google_review_missing: 'google-review',
  loyalty_off: 'loyalty',
  package_no_branch: 'make-package',
  membership_no_branch: 'make-membership',
  nothing_on_sale: 'make-package',
  plan_inactive: 'plan-billing',
  no_closing_yesterday: 'cash-closing',
  home_no_pin: 'home-service-setup',
  home_no_area: 'home-service-setup',
  home_no_service: 'home-service-setup',
};

/** The screen of the first failing check this login can fix; undefined when it can fix none of them. */
export function fixRoute(
  article: string,
  failing: readonly SetupCheck[],
  role: Role | null,
): string | undefined {
  for (const check of failing) {
    const by =
      check === 'nothing_on_sale' && article === 'sell-membership'
        ? 'make-membership'
        : FIXED_BY[check];
    const fix = helpArticle(HELP_ARTICLES, by);
    if (role && fix?.route && fix.roles.includes(role)) return fix.route;
  }
  return undefined;
}
