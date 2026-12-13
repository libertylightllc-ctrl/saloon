/**
 * Stands in for zod's list of 64 languages (`z.locales`) in the web build (speed project, 13 Dec 2026). The app
 * writes its own form messages through i18n and never reads z.locales; zod sets English itself. This keeps about
 * 300 KB of unused messages out of the download every page shares. See metro.config.js.
 */
export { default as en } from 'zod/v4/locales/en.js';
