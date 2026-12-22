/**
 * The last migration every help article was re-read against (owner, 21 Dec 2026). When a newer migration changes a
 * database function that an article's screens use, changes.test.ts fails and names the articles to re-read; after
 * re-reading them (and fixing what changed), raise this number to that migration. 180 (Help A to Z Part 5): Getting
 * Started and In Your Salon written into getting-started and help; payroll, my-pay and plan-inactive only share Home. 186 (Special Hours):
 * three new articles; opening-hours and booking-page say what usual hours, Special Hours and breaks do; the others only
 * share the list of business days or the queue's notice.
 */
export const HELP_REVIEWED_AT = 186;
