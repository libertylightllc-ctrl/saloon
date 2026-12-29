import { usePathname, useRouter, type Href } from 'expo-router';

import { parentPath } from './navigation';

/** Back to where the person came from. Without history (a refreshed page, a link) to the page above, instead of nothing. */
export function useGoBack() {
  const router = useRouter();
  const pathname = usePathname();
  return () => (router.canGoBack() ? router.back() : router.replace(parentPath(pathname) as Href));
}
