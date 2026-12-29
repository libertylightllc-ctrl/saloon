const KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

/** A date's key under `common.days`: the short day names, which fit where a row of seven days is narrow. */
export const dayKey = (date: string) => KEYS[new Date(`${date}T12:00:00Z`).getUTCDay()]!;
