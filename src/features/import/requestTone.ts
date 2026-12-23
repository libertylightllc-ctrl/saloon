import type { RequestStatus } from './api';

export const REQUEST_TONE = { waiting: 'warning', working: 'primary', done: 'success', returned: 'warning', taken_back: 'neutral', expired: 'neutral' } as const satisfies Record<RequestStatus, string>;
