import { usePathname, useRouter, type Href } from 'expo-router';

import { parentPath } from '@/lib/navigation';

/**
 * Back, and where a form goes once it is saved. Without a page to go back to (opened by its address, or refreshed) it is
 * the screen above this one: a form that stays open and filled would be saved twice (owner, 2 Jan 2027).
 */
export function useGoBack(): () => void {
  const router = useRouter();
  const pathname = usePathname();
  return () => (router.canGoBack() ? router.back() : router.replace(parentPath(pathname) as Href));
}
