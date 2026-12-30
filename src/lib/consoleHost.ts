/**
 * The Console's own address, console.saloqo.com (console.localhost on a computer): the same app and server, but it shows only the
 * Console, behind a sign-in of its own (Console login, 30 Dec 2026). A browser keeps each address apart, so the Console and a
 * salon can be open and signed in at the same time.
 */
import { Platform } from 'react-native';

export const isConsoleHost = (host: string | undefined): boolean => /^console\./.test(host ?? '');

export const onConsoleAddress = Platform.OS === 'web' && typeof window !== 'undefined' && isConsoleHost(window.location?.hostname);
