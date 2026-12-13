/**
 * The platform console at /admin too (full update, Phase 6 g): sends you on to /console, which runs the same checks.
 * A redirect rather than a second copy of the screen, so the console's code stays out of the download every page
 * shares (speed project, 13 Dec 2026).
 */
import { Redirect } from 'expo-router';

export default function AdminRedirect() {
  return <Redirect href="/console" />;
}
