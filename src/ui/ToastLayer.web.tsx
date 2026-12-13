/**
 * The web's sheets are dialogs drawn on their own layer at the top of the page (BottomSheet.web.tsx), so a toast drawn
 * in place would sit behind an open sheet. Toasts get a layer of their own above that one, and keep the app's
 * direction (Arabic, Urdu).
 */
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { StyleSheet } from 'react-native';

import { DirectionView, useDirection } from '@/theme';

export function ToastLayer({ children }: { children: ReactNode }) {
  const direction = useDirection();
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div style={layer}>
      <DirectionView direction={direction} style={styles.fill}>
        {children}
      </DirectionView>
    </div>,
    document.body,
  );
}

/** Above the dialogs' layer (React Native Web puts them at z-index 9999); never catches a tap. */
const layer = { position: 'fixed', inset: 0, zIndex: 10000, pointerEvents: 'none', display: 'flex' } as const;

const styles = StyleSheet.create({ fill: { flex: 1 } });
