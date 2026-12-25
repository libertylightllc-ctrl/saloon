import { reportTypesFor } from './api';

const on = { vat_mode: 'on' };
const off = { vat_mode: 'off' };

it('lists the VAT report only while the branch is registered for VAT (F2)', () => {
  expect(reportTypesFor('owner', on)).toContain('vat');
  expect(reportTypesFor('owner', on)).toContain('tax_codes');
  expect(reportTypesFor('owner', off)).not.toContain('tax_codes');
  expect(reportTypesFor('accountant', on)).toContain('vat');
  expect(reportTypesFor('owner', off)).not.toContain('vat');
  expect(reportTypesFor('accountant', off)).not.toContain('vat');
  expect(reportTypesFor('owner', off)).toEqual(['monthly', 'staff', 'closing', 'stock', 'shortages', 'no_shows', 'customers', 'prepaid', 'leave']);
  // Leave shows pay lost, so a manager does not get it (Release 2).
  expect(reportTypesFor('manager', on)).not.toContain('leave');
  // Managers and stylists never had it.
  expect(reportTypesFor('manager', on)).not.toContain('vat');
  expect(reportTypesFor('staff', on)).toEqual(['staff']);
});

it('lists the Pet Report only at a pet grooming branch, for the owner, managers and the accountant (Release 6B)', () => {
  const pets = { vat_mode: 'off', pets: true };
  for (const role of ['owner', 'accountant', 'manager'] as const) {
    expect(reportTypesFor(role, pets)).toContain('pets');
    expect(reportTypesFor(role, off)).not.toContain('pets');
  }
  expect(reportTypesFor('staff', pets)).toEqual(['staff']);
  expect(reportTypesFor('cashier', pets)).toEqual([]);
});

it('lists Home Visits once the branch has set Home Service up; a stylist sees their own', () => {
  const home = { vat_mode: 'off', home: true };
  for (const role of ['owner', 'accountant', 'manager', 'staff'] as const) {
    expect(reportTypesFor(role, home)).toContain('home_visits');
    expect(reportTypesFor(role, off)).not.toContain('home_visits');
  }
});
