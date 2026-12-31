/**
 * Where someone signed in goes when they open a sign-in screen. The Contact page is for visitors and for people who
 * cannot sign in; someone signed in reaches the team in More → Help & support, so /contact opens that instead of Home
 * (the owner's answers to the A-to-Z report, 14 Dec 2026). A platform owner without a salon has the console instead.
 * - `openedAtContact`: the website page was opened at /contact and the sign-in is being checked for the first time.
 *   The router's path is no help then: it reads "/" (and the address bar can show /contact for any page) while the
 *   sign-in screens wait behind the splash.
 * - `/support`: the guard is still drawn for a moment after the move; it must keep pointing there.
 */
export function signedInHome(pathname: string, openedAtContact: boolean, platformOnly: boolean): '/support' | '/' {
  if (platformOnly) return '/';
  return openedAtContact || pathname === '/contact' || pathname === '/support' ? '/support' : '/';
}
