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
  () => require('./src/lib/start/01-react-dom'),
  () => require('./src/lib/start/02-views'),
  () => require('./src/lib/start/03-navigation-core'),
  () => require('./src/lib/start/04-navigation-web'),
  () => require('./src/lib/start/05-navigation-parts'),
  () => require('./src/lib/start/06-stack'),
  () => require('./src/lib/start/07-router'),
  () => require('./src/lib/start/08-database'),
  () => require('./src/lib/start/09-queries'),
  () => require('./src/lib/start/10-translations'),
  () => require('./src/lib/start/11-checks'),
  () => require('./src/lib/start/12-forms'),
  () => require('./src/lib/start/13-dates'),
  () => require('./src/lib/start/14-words'),
  () => require('./src/lib/start/15-connection'),
  () => require('./src/lib/start/16-drawing'),
  () => require('./src/lib/start/17-icons'),
  () => require('./src/lib/start/18-look'),
  () => require('./src/lib/start/19-parts'),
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
  performance.mark?.(`start ${next}`); // for the speed recording (scripts in the speed project's CI runs)
  channel.port2.postMessage(null);
};
channel.port2.postMessage(null);
