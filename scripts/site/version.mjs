/**
 * The app's version for pages that stay open over an update (src/features/update): a print of the built page, which
 * names every script by its content. The page carries it in a meta tag; /version.json gives the website's newest one.
 */
import { createHash } from 'node:crypto';

export const versionOf = (page) => createHash('sha256').update(page).digest('hex').slice(0, 16);

export function withVersion(page, version) {
  if (!page.includes('</head>')) throw new Error('The app page has no </head> for its version.');
  return page.replace('</head>', () => `<meta name="app-version" content="${version}"/></head>`);
}
