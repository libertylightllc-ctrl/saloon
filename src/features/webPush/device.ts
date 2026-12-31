/**
 * Which device and browser this is, for website notifications and the "Add Saloqo To Your Phone" guide (the owner's Web
 * Push brief, 16 Dec 2026): each shows only this device's steps. Pure, so the tests can try every browser.
 */

/** The devices the guide has steps for; `other…` get one plain line instead. */
export type DeviceKind =
  | 'iphoneSafari'
  | 'iphoneChrome'
  | 'iphoneOther'
  | 'androidChrome'
  | 'androidOther'
  | 'macSafari'
  | 'computerChrome'
  | 'computerEdge'
  | 'other';

/** How many steps each device's guide has (addToPhone.steps.<device>.step1…). */
export const GUIDE_STEPS: Partial<Record<DeviceKind, number>> = {
  iphoneSafari: 4,
  iphoneChrome: 3,
  androidChrome: 3,
  macSafari: 3,
  computerChrome: 3,
  computerEdge: 3,
};

/** iPhone or iPad (an iPad asks for the computer site, so it reads "Macintosh" with a touch screen). */
export function isIos(userAgent: string, touchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1);
}

export function deviceKind(userAgent: string, touchPoints = 0): DeviceKind {
  const ua = userAgent;
  if (isIos(ua, touchPoints)) {
    if (/CriOS\//.test(ua)) return 'iphoneChrome';
    // Firefox, Edge, Opera and the apps' own browsers (Instagram, Facebook, Google) cannot add to the Home Screen.
    if (/FxiOS|EdgiOS|OPiOS|GSA\/|FBAN|FBAV|Instagram|Line\//.test(ua)) return 'iphoneOther';
    return 'iphoneSafari';
  }
  if (/Android/.test(ua)) {
    const chrome = /Chrome\/\d/.test(ua) && !/EdgA|OPR\/|SamsungBrowser|Firefox|; wv\)|FBAN|FBAV|Instagram/.test(ua);
    return chrome ? 'androidChrome' : 'androidOther';
  }
  if (/Edg\//.test(ua)) return 'computerEdge';
  if (/Chrome\/\d/.test(ua) && !/OPR\/|Firefox/.test(ua)) return 'computerChrome';
  if (/Macintosh/.test(ua) && /Version\/[\d.]+ Safari\//.test(ua)) return 'macSafari';
  return 'other';
}

/** "Chrome · Android": kept with the subscription so the owner can tell their devices apart. */
export function deviceLabel(userAgent: string, touchPoints = 0): string {
  const ua = userAgent;
  const system = /iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)
    ? 'iPad'
    : /iPhone|iPod/.test(ua)
      ? 'iPhone'
      : /Android/.test(ua)
        ? 'Android'
        : /CrOS/.test(ua)
          ? 'ChromeOS'
          : /Windows/.test(ua)
            ? 'Windows'
            : /Macintosh/.test(ua)
              ? 'Mac'
              : /Linux/.test(ua)
                ? 'Linux'
                : null;
  const browser = /SamsungBrowser/.test(ua)
    ? 'Samsung Internet'
    : /Edg(A|iOS)?\//.test(ua)
      ? 'Edge'
      : /OPR\/|OPiOS/.test(ua)
        ? 'Opera'
        : /Firefox|FxiOS/.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  return [browser, system].filter(Boolean).join(' · ') || 'Browser';
}
