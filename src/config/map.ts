/**
 * The map's one setting (Release 4). OpenFreeMap: free pictures of the world's streets, for businesses too, with no key
 * and no account. It gets the part of the map on screen, never a name, an address or a pin. Another map in the same
 * format works by changing this address (or EXPO_PUBLIC_MAP_STYLE when the app is built).
 */
export const MAP_STYLE_URL =
  process.env.EXPO_PUBLIC_MAP_STYLE || 'https://tiles.openfreemap.org/styles/liberty';

/**
 * MapLibre, the software that draws the map: copied from its package to public/map/<version> when the website is built
 * (scripts/map-files.mjs) and loaded only when someone opens a map. The version is the one in package.json (a test
 * checks it), so a new version gets a new address and nobody keeps an old copy.
 */
export const MAP_VERSION = '5.24.2';
export const MAP_FILES = `/map/${MAP_VERSION}`;
