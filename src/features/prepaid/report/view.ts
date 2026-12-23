/**
 * The Prepaid & Loyalty report as one description per list (packages, memberships, gift cards, points): the figures on
 * top, the table and the CSV, so screen, PDF and CSV always say the same. Pure; tested in view.test.ts.
 */
import type { PrepaidReportData } from './api';
import { membershipsView, packagesView } from './holdingsView';
import { giftCardsView, pointsView } from './moneyView';
import type { Helpers, PrepaidView } from './words';

export const PREPAID_SECTIONS = ['packages', 'memberships', 'gift_cards', 'points'] as const;
export type PrepaidSection = (typeof PREPAID_SECTIONS)[number];

/** The lists there are: points only while the salon has loyalty. */
export const sectionsOf = (d: PrepaidReportData): PrepaidSection[] =>
  PREPAID_SECTIONS.filter((s) => s !== 'points' || d.points !== null);

export const nothingHeld = (d: PrepaidReportData) =>
  !d.packages.length && !d.memberships.length && !d.gift_cards.length && !d.points?.length;

export function buildPrepaidView(
  d: PrepaidReportData,
  section: PrepaidSection,
  helpers: Helpers,
): PrepaidView {
  switch (section) {
    case 'packages':
      return packagesView(d, helpers);
    case 'memberships':
      return membershipsView(d, helpers);
    case 'gift_cards':
      return giftCardsView(d, helpers);
    case 'points':
      return pointsView(d, helpers);
  }
}
