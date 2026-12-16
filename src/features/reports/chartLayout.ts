/** The narrowest box a label under a bar gets (a day of the month, "31", needs about 12 px). */
const MIN_LABEL_BOX = 26;

/**
 * Bar and label sizes for `count` bars across `plot` px. Every bar fits the card: a 31-day month on a phone gets thin
 * bars rather than losing its last week off the edge; a few bars spread out (slots up to 96 px) so their names have room,
 * each bar at most 22 px wide. The chart library draws a label in a box that starts half a gap before its bar and is
 * labelWidth + gap wide, so a label wider than its bar leaned right: long names ran into the next label and the month's
 * last day was cut at the card's edge (small fixes, 17 Dec 2026). `shift` moves the text back to sit centred under its bar.
 */
export function barLayout(plot: number, count: number) {
  const slot = count ? Math.max(4, Math.min(96, plot / count)) : 0;
  const barWidth = Math.max(3, Math.min(22, slot * 0.6));
  const gap = Math.max(2, slot - barWidth);
  const labelWidth = Math.max(barWidth, MIN_LABEL_BOX - gap);
  return { slot, barWidth, gap, labelWidth, shift: (barWidth - labelWidth) / 2 };
}
