/**
 * Copies the map's software (MapLibre, and its helper that writes Arabic, Persian and Urdu place names the right way
 * round) from its packages to public/map/<version>, where the website serves it. Runs before the website is built and
 * before the browser tests; the copies are not kept in git. The app loads them only when someone opens a map.
 */
import { copyFileSync, mkdirSync, readFileSync, rmSync } from 'node:fs';

const at = (path) => new URL(`../${path}`, import.meta.url);
const { version } = JSON.parse(readFileSync(at('node_modules/maplibre-gl/package.json'), 'utf8'));
const to = `public/map/${version}`;

rmSync(at('public/map'), { recursive: true, force: true });
mkdirSync(at(to), { recursive: true });
for (const [from, name] of [
  ['maplibre-gl/dist/maplibre-gl-csp.js', 'maplibre-gl.js'],
  ['maplibre-gl/dist/maplibre-gl-csp-worker.js', 'maplibre-gl-worker.js'],
  ['maplibre-gl/dist/maplibre-gl.css', 'maplibre-gl.css'],
  ['maplibre-gl/LICENSE.txt', 'LICENSE-maplibre-gl.txt'],
  ['@mapbox/mapbox-gl-rtl-text/dist/mapbox-gl-rtl-text.js', 'rtl-text.js'],
  ['@mapbox/mapbox-gl-rtl-text/LICENSE.md', 'LICENSE-rtl-text.md'],
])
  copyFileSync(at(`node_modules/${from}`), at(`${to}/${name}`));
console.log(`map files: ${to}`);
