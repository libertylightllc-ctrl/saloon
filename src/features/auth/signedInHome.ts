/**
 * Where someone signed in goes when they open a sign-in screen. The Contact page is for visitors and for people who
 * cannot sign in; someone signed in reaches the team in More → Help & support, so /contact opens that instead of Home
 * (Arafath's answers to the A-to-Z report, 14 Dec 2026). A platform owner without a salon has the console instead.
 * `paths` are the router's path and, on the website, the address bar: while the sign-in is checked the router reads "/"
 * for a /contact page load, and the guard is still drawn for a moment after the move, at /support (it must keep
 * pointing there, or it sends the person on to Home).
 */
export function signedInHome(paths: readonly string[], platformOnly: boolean): '/support' | '/' {
  return paths.some((p) => /^\/(contact|support)$/.test(p)) && !platformOnly ? '/support' : '/';
}
