/** react-dom ships without types here; the web toast layer (src/ui/ToastLayer.web.tsx) only needs its portal. */
declare module 'react-dom' {
  import type { ReactNode, ReactPortal } from 'react';

  export function createPortal(children: ReactNode, container: Element | DocumentFragment): ReactPortal;
}
