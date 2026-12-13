/**
 * The website's start (speed project, 13 Dec 2026): expo-router's own start (index.ts, the phones'), in steps. Each
 * step starts some of the libraries and app code the first screen needs (src/lib/start/), then lets the browser
 * breathe — draw, answer a tap — before the next. Done in one go, starting kept a phone busy for a long moment, which
 * Lighthouse counts against the page. Nothing runs that would not run anyway; it only runs a little earlier, in
 * smaller pieces. A step that fails is left for the last one to meet again and fail the usual way.
 */
import '@expo/metro-runtime'; // first, as in expo-router/entry-classic

/* eslint-disable @typescript-eslint/no-require-imports -- each require is one step, run when its turn comes */
const steps: (() => unknown)[] = [
  () => require('./src/lib/start/1-view'),
  () => require('./src/lib/start/2-navigation-core'),
  () => require('./src/lib/start/3-navigation-web'),
  () => require('./src/lib/start/4-router'),
  () => require('./src/lib/start/5-data'),
  () => require('./src/lib/start/6-words'),
  () => require('./src/lib/start/7-forms'),
  () => require('./src/lib/start/8-app'),
  () => require('./src/lib/start/9-look'),
];
const start = () => require('expo-router/entry');
/* eslint-enable @typescript-eslint/no-require-imports */

// A message to itself comes back as a new task at once (a timer would wait at least 4 ms after a few rounds).
const channel = new MessageChannel();
let next = 0;
channel.port1.onmessage = () => {
  const step = steps[next++];
  if (!step) {
    channel.port1.close();
    start();
    return;
  }
  try {
    step();
  } catch {
    // the last step meets it again
  }
  channel.port2.postMessage(null);
};
channel.port2.postMessage(null);
