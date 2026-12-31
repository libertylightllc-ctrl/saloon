/**
 * Which device's steps the guides show (the owner's Web Push brief, 16 Dec 2026): each device sees only its own.
 * Real user agents of the browsers named in the brief, and some that cannot add to the Home Screen.
 */
import { deviceKind, deviceLabel, GUIDE_STEPS, isIos } from './device';

const UA = {
  iphoneSafari:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneChrome:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
  iphoneInstagram:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0.0.30.109',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  androidChrome:
    'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  androidSamsung:
    'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36',
  androidWebView:
    'Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36',
  macSafari:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  macChrome:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  windowsChrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  windowsEdge:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0',
  windowsFirefox: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:133.0) Gecko/20100101 Firefox/133.0',
};

it('knows each device the guide has steps for', () => {
  expect(deviceKind(UA.iphoneSafari, 5)).toBe('iphoneSafari');
  expect(deviceKind(UA.iphoneChrome, 5)).toBe('iphoneChrome');
  expect(deviceKind(UA.androidChrome, 5)).toBe('androidChrome');
  expect(deviceKind(UA.macSafari, 0)).toBe('macSafari');
  expect(deviceKind(UA.macChrome, 0)).toBe('computerChrome');
  expect(deviceKind(UA.windowsChrome, 0)).toBe('computerChrome');
  expect(deviceKind(UA.windowsEdge, 0)).toBe('computerEdge');
});

it('an iPad asks for the computer site but is an iPhone-like device (Safari, Home Screen)', () => {
  expect(isIos(UA.ipad, 5)).toBe(true);
  expect(deviceKind(UA.ipad, 5)).toBe('iphoneSafari');
  expect(isIos(UA.macSafari, 0)).toBe(false);
});

it('browsers that cannot add to the Home Screen get one plain line instead', () => {
  expect(deviceKind(UA.iphoneInstagram, 5)).toBe('iphoneOther');
  expect(deviceKind(UA.androidSamsung, 5)).toBe('androidOther');
  expect(deviceKind(UA.androidWebView, 5)).toBe('androidOther');
  expect(deviceKind(UA.windowsFirefox, 0)).toBe('other');
  expect(deviceKind('', 0)).toBe('other');
  expect(GUIDE_STEPS.iphoneOther).toBeUndefined();
  expect(GUIDE_STEPS.other).toBeUndefined();
});

it('labels each device for the person’s list of devices', () => {
  expect(deviceLabel(UA.iphoneSafari)).toBe('Safari · iPhone');
  expect(deviceLabel(UA.iphoneChrome)).toBe('Chrome · iPhone');
  expect(deviceLabel(UA.ipad, 5)).toBe('Safari · iPad');
  expect(deviceLabel(UA.androidChrome)).toBe('Chrome · Android');
  expect(deviceLabel(UA.androidSamsung)).toBe('Samsung Internet · Android');
  expect(deviceLabel(UA.windowsEdge)).toBe('Edge · Windows');
  expect(deviceLabel(UA.windowsFirefox)).toBe('Firefox · Windows');
  expect(deviceLabel(UA.macSafari)).toBe('Safari · Mac');
  expect(deviceLabel('')).toBe('Browser');
});
