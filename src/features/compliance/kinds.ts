/** What an owner's list of old papers holds: numbers are written down, not downloaded. */
export const oldKind = (papers: readonly { path: string | null; number: string | null }[]) =>
  !papers.some((p) => p.path) ? 'numbers' : papers.some((p) => p.number) ? 'both' : 'copies';

/** Nothing to tick: no payroll for that month yet, or nobody in it is paid through WPS. */
export const wpsNone = (w: { salaries?: number }) => (w.salaries ? ('compliance.wps.noneWps' as const) : ('compliance.wps.none' as const));
