/**
 * The last migration every help article was re-read against (owner, 21 Dec 2026). When a newer migration changes a
 * database function that an article's screens use, changes.test.ts fails and names the articles to re-read; after
 * re-reading them (and fixing what changed), raise this number to that migration.
 */
export const HELP_REVIEWED_AT = 177;
