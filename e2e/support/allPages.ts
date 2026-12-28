/** Every page of the app by login type (143-every-page-fits, and the pictures of them). */
import type { FullSalon } from './fullSalon';

/** Every page an owner can open, with rows in it. */
export const ownerPages = (s: FullSalon): string[][] => [
  ['/', '/queue', '/sale', '/customers', '/more', '/sales', `/sales/${s.sale}`, '/expenses', `/expenses/${s.expense}`, '/expenses/new', '/purchases', `/purchases/${s.bill}`, '/purchases/new', '/cash-closing', `/cash-closing/${s.closedDay}`],
  ['/accounts', '/accounts/close-period', '/payroll', '/payroll/adjustments', '/commission', '/approvals', '/reports'],
  ['/services', '/services/categories', '/services/form', `/services/form?id=${s.service}`, '/inventory', `/inventory/${s.item}`, '/inventory/form', '/inventory/count', '/inventory/opening', '/staff', `/staff/${s.person}`, '/staff/form', '/staff/logins', '/attendance', '/leave', '/compliance', '/compliance/doc'],
  [`/customers/${s.customer}`, '/customers/form', '/gift-cards', '/waitlist', '/waitlist/add', '/appointment/new?kind=booking', '/appointment/new?kind=walk_in', '/appointment/group', '/deliveries', '/deliveries/new', '/home-visits', '/home-visits/pay', '/hours', '/hours/edit', '/hours/holidays', '/help', '/help/calendar', '/support'],
  ['/settings/backup', '/settings/booking-rules', '/settings/branch', '/settings/branches', '/settings/bring-data', '/settings/bring-data/team', '/settings/controls', '/settings/home-service', '/settings/hours', '/settings/leave-types', '/settings/loyalty', '/settings/memberships', '/settings/packages', '/settings/tax-items', '/settings/tax', '/settings/team', '/plan', '/profile', '/notifications', '/notification-settings', '/add-to-phone'],
];
export const staffPages = ['/', '/queue', '/sale', '/customers', '/customers/mine', '/pay', '/more', '/attendance', '/leave', '/hours', '/notifications', '/notification-settings', '/profile', '/help'];
export const deskPages = ['/', '/queue', '/sale', '/customers', '/more', '/sales', '/cash-closing', '/appointment/new?kind=booking', '/waitlist', '/gift-cards', '/attendance', '/leave', '/deliveries', '/profile'];
export const managerPages = ['/', '/more', '/reports?type=closing', '/approvals', '/staff', '/attendance', '/leave', '/payroll', '/accounts', '/inventory', '/compliance', '/settings/booking-rules'];
export const visitorPages = (s: FullSalon, lang: string) => ['/sign-in', '/sign-up', '/forgot-password', '/contact', '/privacy', '/terms', `/b/${s.slug}?lang=${lang}`, ...s.links.map((l) => `${l}?lang=${lang}`)];
export const petPages = (s: { customer: string; slug: string }, lang: string) => ['/', '/queue', '/sale', '/customers', `/customers/${s.customer}`, '/pets-due', '/vaccinations', '/settings/pets', '/appointment/new?kind=booking', '/services', '/reports', `/b/${s.slug}?lang=${lang}`];
