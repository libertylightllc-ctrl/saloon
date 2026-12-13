/**
 * react-dom ships without types here. The web toast layer (src/ui/ToastLayer.web.tsx) only needs its portal, and the
 * website's start (src/lib/start/1-view.ts) only names its root.
 */
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';

  export function createPortal(children: ReactNode, container: Element | DocumentFragment): ReactPortal;
}

declare module 'react-dom/client' {
  export function createRoot(container: Element | DocumentFragment): unknown;
}
