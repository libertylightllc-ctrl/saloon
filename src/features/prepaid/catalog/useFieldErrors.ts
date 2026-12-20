/**
 * Save stays off while any number field holds something it can't take (Release 3.1, part D). Each field reports
 * whether it is wrong; a field that is hidden or removed reports itself fine, so it can't keep Save off unseen.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

/** The form's side: `report(name)` for each field, `any` while one of them is wrong. */
export function useFieldErrors() {
  const [wrong, setWrong] = useState<Record<string, boolean>>({});
  const report = useCallback(
    (name: string) => (isWrong: boolean) =>
      setWrong((w) => (Boolean(w[name]) === isWrong ? w : { ...w, [name]: isWrong })),
    [],
  );
  return { any: Object.values(wrong).some(Boolean), report };
}

/** The field's side: tells the form when it becomes wrong or fine, and fine when it goes away. */
export function useReportWrong(
  isWrong: boolean,
  onWrong: ((isWrong: boolean) => void) | undefined,
) {
  // The form's callback is made anew each render; only a change of right or wrong is reported.
  const latest = useRef(onWrong);
  useEffect(() => {
    latest.current = onWrong;
  });
  useEffect(() => {
    latest.current?.(isWrong);
  }, [isWrong]);
  useEffect(() => () => latest.current?.(false), []);
}
