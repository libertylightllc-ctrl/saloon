/** One number for a sale everywhere: its receipt's; a sale from before receipts had numbers keeps the running one. */
import { i18n, initI18n } from '@/lib/i18n';

import { saleNo, saleTitle } from './saleNumber';

beforeAll(() => initI18n('en'));

it('uses the receipt number, and "#" only where there is none', () => {
  expect([saleNo({ number: 1001, receipt_no: 'DT-000001' }), saleTitle({ number: 1001, receipt_no: 'DT-000001' }, i18n.t)]).toEqual(['DT-000001', 'DT-000001']);
  expect([saleNo({ number: 1001, receipt_no: null }), saleTitle({ number: 1001 }, i18n.t)]).toEqual(['#1001', 'Sale #1001']);
});
