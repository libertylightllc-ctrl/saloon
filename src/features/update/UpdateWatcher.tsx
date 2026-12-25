/** Phones get new versions from the app store: nothing to watch. The website's own is UpdateWatcher.web.tsx. */
import type { ReactNode } from 'react';

export function UpdateWatcher({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
