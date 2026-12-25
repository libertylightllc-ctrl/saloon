import { canChangeTip, movableTip, tipChange, tipOfSale, unnamedTip, type TipSale } from './tipPeople';

const sale: TipSale = {
  tip_minor: 1_500, tip_employee_id: 'noura', tip_bather_id: 'sami', tip_bather_minor: 500, refunds: [],
  sale_lines: [
    { employee_id: 'noura', employees: { full_name: 'Noura' }, sale_line_shares: { employee_id: 'sami', employees: { full_name: 'Sami' } } },
    { employee_id: 'noura', employees: { full_name: 'Noura' }, sale_line_shares: null },
  ],
};

it('says who has which part of the tip', () => {
  expect(tipOfSale(sale).people).toEqual([{ name: 'Noura', amount: 1_000 }, { name: 'Sami', amount: 500 }]);
  expect(tipOfSale({ ...sale, tip_bather_id: null, tip_bather_minor: 0, tip_employee_id: 'sami' })).toMatchObject({ people: [{ name: 'Sami', amount: 1_500 }], choice: { kind: 'person', id: 'sami' } });
  expect(tipOfSale({ ...sale, sale_lines: [sale.sale_lines[1]!] }).pairs).toEqual([]);
});

it('a manager or the owner changes it, until some of it was given back', () => {
  expect(canChangeTip(sale, 'manager')).toBe(true);
  expect(canChangeTip(sale, 'cashier')).toBe(false);
  expect(canChangeTip({ ...sale, refunds: [{ tip_minor: 100 }] }, 'owner')).toBe(false);
  expect(canChangeTip({ ...sale, sale_lines: [sale.sale_lines[1]!] }, 'owner')).toBe(false);
});

it('sends the pair and the bather’s part', () => {
  const pairs = [{ groomerId: 'noura', batherId: 'sami' }];
  const both = { tip_employee_id: 'noura', tip_bather_id: 'sami' };
  expect(tipChange({ kind: 'person', id: 'noura' }, pairs, 1_500, 750)).toEqual({ ...both, tip_bather_minor: 0 });
  expect(tipChange({ kind: 'person', id: 'sami' }, pairs, 1_500, 750)).toEqual({ ...both, tip_bather_minor: 1_500 });
  expect(tipChange({ kind: 'split', ...pairs[0]!, batherMinor: null }, pairs, 1_500, 750)).toEqual({ ...both, tip_bather_minor: 750 });
});

it('an ordinary sale: one person has the whole tip, and it is not changed here', () => {
  const plain: TipSale = { ...sale, tip_employee_id: 'ali', tip_bather_id: null, tip_bather_minor: 0, sale_lines: [sale.sale_lines[1]!], tip_person: { full_name: 'Ali' } };
  expect(tipOfSale(plain)).toMatchObject({ people: [{ name: 'Ali', amount: 1_500 }], choice: null });
  expect(canChangeTip(plain, 'owner')).toBe(false);
  expect(unnamedTip(plain)).toBe(0);
});

it('a tip nobody was chosen for: what is left of it', () => {
  const nobody: TipSale = { ...sale, tip_employee_id: null, tip_bather_id: null, tip_bather_minor: 0 };
  expect(unnamedTip(nobody)).toBe(1_500);
  expect(unnamedTip({ ...nobody, refunds: [{ tip_minor: 500 }] })).toBe(1_000);
  expect(unnamedTip({ ...nobody, tip_minor: 0 })).toBe(0);
});

it('one the owner gave to someone afterwards can still move; one named on the sale cannot', () => {
  const given: TipSale = { ...sale, tip_employee_id: 'ali', tip_bather_id: null, tip_bather_minor: 0, tip_given_at: '2026-12-26T06:00:00Z' };
  expect(movableTip(given)).toBe(1_500);
  expect(movableTip({ ...given, refunds: [{ tip_minor: 500 }] })).toBe(1_000);
  expect(movableTip({ ...given, refunds: [{ tip_minor: 1_500 }] })).toBe(0);
  expect(movableTip({ ...given, tip_given_at: null })).toBe(0);
  expect(movableTip({ ...given, tip_given_at: undefined })).toBe(0);
  expect(movableTip({ ...given, tip_employee_id: null })).toBe(0);
});
