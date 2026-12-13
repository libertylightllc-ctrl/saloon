/**
 * Expo's Metro settings, plus one: date-fns-tz reads a single helper (getDefaultOptions) from the date-fns index,
 * which would put all of date-fns and its ~90 languages in the website's download (website brief 4.4). That import
 * goes to the helper's own file instead. And zod's own list of 64 languages, which the app never reads (it writes
 * its form messages through i18n), is swapped for English only (speed project, 13 Dec 2026).
 */
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const tz = `${path.sep}date-fns-tz${path.sep}`;
const zod = `${path.sep}zod${path.sep}v4${path.sep}`;
const zodLocales = path.join(__dirname, 'scripts', 'metro', 'zod-locales.js');

config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === 'date-fns' && context.originModulePath.includes(tz)) {
    return context.resolveRequest(context, 'date-fns/getDefaultOptions', platform);
  }
  if (moduleName === '../locales/index.js' && context.originModulePath.includes(zod)) {
    return { type: 'sourceFile', filePath: zodLocales };
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
