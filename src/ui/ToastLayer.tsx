import type { ReactNode } from 'react';

/** Phones draw the toast in place, above the sheets (the sheet host sits inside the toast provider). */
export function ToastLayer({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
