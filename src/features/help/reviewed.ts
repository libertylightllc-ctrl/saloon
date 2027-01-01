/**
 * The last migration every help article was re-read against (owner, 21 Dec 2026). When a newer migration changes a
 * database function that an article's screens use, changes.test.ts fails and names the articles to re-read; after
 * re-reading them (and fixing what changed), raise this number to that migration. 180 (Help A to Z Part 5): Getting
 * Started and In Your Salon written into getting-started and help; payroll, my-pay and plan-inactive only share Home. 183
 * (plans, 22 Dec 2026): new articles for plans, paid commission and the product list; plan-billing, plan-inactive,
 * staff-login, commission, payroll and my-pay changed; the rest only share the plan's locks, which the page itself shows.
 * 186 (Special Hours):
 * three new articles; opening-hours and booking-page say what usual hours, Special Hours and breaks do; the others only
 * share the list of business days or the queue's notice. 190 (prepaid clarity): two new articles (the gift card page, the
 * Prepaid & Loyalty report); packages, memberships, the card, loyalty, gift cards, receipts, customer history and
 * reports changed; the others only share the sale or the customer's page. 187 (plans in the free time) was written into
 * the plan articles with it. 196 (Home Service): four new articles (setting it up, booking a visit, the stylist's day,
 * cash handed in); add-service, booking-page, make-package, make-membership, cash-closing, customer-history and
 * starter-includes say what it adds; the others only share the free times, the sale or the queue, and still hold. 199 (Bring
 * Your Data): seven new articles; customer-history says what the visits from the old app are; add-customer links to the new
 * boxes and to importing; the others only share the customer's page or the queue, and still hold.
 * 204 (Pet Grooming): six new articles; salon-type, booking-page, new-booking, queue, home-service-setup, add-customer,
 * add-service and make-package say what a pet salon adds; the others only share the queue, the services list, Branch
 * Settings or the sale, which stay the same without pets, and still hold.
 * 205 to 207 (opening balances, files of 28 Dec): five new articles; gift-cards, opening-stock, import-undo and import-team say what they add; the
 * others only share the imports on Home and Bring Your Data or the customer's page, and still hold.
 * 212 (Pet Grooming fixes): pet-records, pet-settings, pet-visit, opening-hours and compliance say what changed; the others
 * only share the queue, the sale, Branch Settings or the customer's page, and still hold.
 * 220 (Release 6B-1): five new articles; tips, pet-visit, home-service-setup and starter-includes say what changed; the
 * others only share the queue, the sale page, the reports or the customer's page, which stay the same without pets, and
 * still hold.
 * 228 (A–Z check, 25 Dec 2026): cash-closing, controls, tips, accounting, reports, payroll, pay-commission, suppliers-bills,
 * new-booking, walk-in, queue, booking-page, opening-hours and backup say what changed; commission, receipt, refund,
 * find-sale, close-period and home-cash were re-read and still hold.
 * 229 (the owner's phone test, 26 Dec 2026): the receipt behind a link names the bather too; the receipt articles never said
 * otherwise and still hold.
 * 230 (Owner Console fixes, 26 Dec 2026): only the Console, and sign-ins: a browser tab opened again is not written as a
 * sign-in any more. accounting names that list ("who did what, and sign-ins") and still holds; the others only share signing in.
 * 231 to 234 (Release 7 A-1): five new articles (Booking Rules, Approve First, add-ons, a price by person, the waitlist);
 * booking-page, queue, add-service, quick-sale and starter-includes say what changed; the others only share the queue, the
 * services list, Branch Settings or the sale, which stay the same with no rule, add-on or person's price, and still hold.
 * 235 (alerts that are not lost): how an alert is sent again when it did not go. No article says how sending works; those on
 * alerts and notification settings still hold.
 * 236 to 238 (Release 7 A-2): three new articles (group bookings, repeat bookings, free time inside a service); new-booking
 * and starter-includes say what changed; the others only share the services list, the queue, the booking page or the sale,
 * which stay the same without a group, a repeat or free time, and still hold.
 * 239 (a visit started by mistake): the queue article got Put Back and Cancel Visit; the others only share the queue and
 * still hold.
 * 240 (Release 7 C-1): two new articles (Booking Flags, the cancellation policy); the others only share the customer's page,
 * Booking Rules, the booking page or the queue, which stay the same without a flag or a policy, and still hold.
 * The layout fix (28 Dec 2026, no migration): the queue article says how the calendar and Not Closed work.
 * 241 (Release 7 B-1): two new articles (Send Booking Link, Remind Me); the others only share the customer's page or the
 * customer's own booking link, which still work as they say.
 * 242 (old visits, 28 Dec 2026): the queue article says how Completed, No Bill and a later Undo No-show work; the others only
 * share the queue, the customer's page, the sale or the reports, and still hold.
 * 243 (alerts, 29 Dec 2026): online-booking-alerts and notifications say who gets them, how long they stay and how to turn off the
 * sound; deleting a customer also takes the name out of saved alerts; the others only share the queue or Home, and still hold.
 * 248 (the Console's own login, 30 Dec 2026): who is a platform owner is asked more strictly. No salon's screen, right or word
 * changes, so every article still holds.
 * 249 and 250 (the price for the visitor's own country, 1 Jan 2027): price-country says what the price depends on; the other
 * articles only share the plan page's folder, and a salon's own price is worked out as before.
 * 251 (the reminder before a paid plan ends, 1 Jan 2027): plan-billing says that a plan does not renew by itself and when the
 * owner is reminded; the other articles share only the plan page or the alerts, and still hold.
 * 252 and 253 (The Safe Way, 2 Jan 2027): compliance, hygiene-log, payroll, customer-details and customer-flags say what changed
 * (only dates of papers, a tick for a WPS salary, products to avoid, a reason from the list); the others only share the
 * customer's page, Home or the import, and still hold.
 * 254 (who cancels, 3 Jan 2027): queue says what happens to an advance payment when the salon cancels; customer-details says what
 * to do with an allergy; "deposit" is "advance payment" everywhere; compliance says which month WPS shows; the others only share the queue or the customer's page.
 */
export const HELP_REVIEWED_AT = 254;
