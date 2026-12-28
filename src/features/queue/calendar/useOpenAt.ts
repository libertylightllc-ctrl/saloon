import { useEffect, useRef } from 'react';
import type { ScrollView } from 'react-native';

/**
 * Where the calendar opens: once for each day and view, as soon as its data is there. After that it stays where someone
 * scrolled it, also when a booking comes in.
 */
export function useOpenAt(of: string, y: number, ready: boolean) {
  const ref = useRef<ScrollView>(null);
  const opened = useRef<string | null>(null);
  const open = () => {
    if (!ready || opened.current === of || !ref.current) return;
    opened.current = of;
    ref.current.scrollTo({ y, animated: false });
  };
  useEffect(open);
  // A phone app knows the length of the content only after it is laid out.
  return { ref, onContentSizeChange: open };
}
