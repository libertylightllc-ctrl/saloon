/**
 * Where someone signed in goes when they open a sign-in screen. The Contact page is for visitors and for people who
 * cannot sign in; someone signed in reaches the team in More → Help & support, so /contact opens that instead of Home
 * (Arafath's answers to the A-to-Z report, 14 Dec 2026). A platform owner without a salon has the console instead.
 * The sign-in screens' guard is still drawn for a moment after the move, with the new address (/support): it must keep
 * pointing there, or it sends the person on to Home.
 */
export function signedInHome(pathname: string, platformOnly: boolean): '/support' | '/' {
  return /^\/(contact|support)$/.test(pathname) && !platformOnly ? '/support' : '/';
}
