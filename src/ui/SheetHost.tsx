/**
 * What the bottom sheets need at the root of the app: on phones the gesture root and @gorhom's sheet provider. The
 * web has its own SheetHost.web.tsx without them (speed project, 13 Dec 2026), so the web download leaves out the
 * gesture and animation libraries.
 */
import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export function GestureRoot({ children }: { children: ReactNode }) {
  return <GestureHandlerRootView style={styles.fill}>{children}</GestureHandlerRootView>;
}

export function SheetProvider({ children }: { children: ReactNode }) {
  return <BottomSheetModalProvider>{children}</BottomSheetModalProvider>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
