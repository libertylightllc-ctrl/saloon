import { createContext, useContext, type ReactNode } from 'react';

/** True inside the navy band: content there uses white text and white tabs. */
export const OnBandContext = createContext(false);

export function useOnBand(): boolean {
  return useContext(OnBandContext);
}

/**
 * On tablets and computers: the widest the page's header and body may grow (null: the whole width beside the
 * navigation). Set by <Screen>, so its header lines up with its body; every page starts at the same left edge.
 */
export const PageWidthContext = createContext<number | null>(null);

export function usePageWidth(): number | null {
  return useContext(PageWidthContext);
}

/**
 * The pages the side navigation opens directly (tablets and computers). They are top-level there, so their header
 * shows no back arrow. Null on phones.
 */
export const NavRootsContext = createContext<ReadonlySet<string> | null>(null);

/**
 * The help "?" every signed-in screen shows in its header (Help A to Z, 20 Dec 2026). Given by the signed-in layout,
 * so screens before sign-in and the public pages have none.
 */
export const HeaderHelpContext = createContext<ReactNode>(null);

/** "How It Works" on an empty page: this page's help. Given by the signed-in layout, as the "?" is. */
export const EmptyHelpContext = createContext<ReactNode>(null);

/** A card every page below shows first (a feature the salon's plan does not include). Null: none. */
export const ScreenNoticeContext = createContext<ReactNode>(null);

/** How far the screen body is pulled up over the band (Home's hero card). Set by <Screen>. */
export const HeaderOverlapContext = createContext(0);

export function useHeaderOverlap(): number {
  return useContext(HeaderOverlapContext);
}

/**
 * Over the fixed button of a <Screen> with a footer: what went wrong is shown there, where it is always in view, not at
 * the end of a long form under the button (owner, 2 Jan 2027). Null: there is no fixed button, or this is a sheet.
 */
export const FooterErrorContext = createContext<((id: string, error: ReactNode) => void) | null>(null);
