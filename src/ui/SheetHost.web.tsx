/** The web's sheets are plain dialogs (BottomSheet.web.tsx): no gesture root or sheet provider needed. */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

export function GestureRoot({ children }: { children: ReactNode }) {
  return <View style={styles.fill}>{children}</View>;
}

export function SheetProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
