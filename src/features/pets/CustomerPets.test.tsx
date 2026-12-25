/** The pets on a Pet Parent's page: warnings and vaccinations in sight, the form's own rules, and who may do what. */
import { fireEvent, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';

import { shiftBusinessDate } from '@/lib/dates';
import { branchToday } from '@/lib/branchDay';
import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import { CustomerPets } from './CustomerPets';
import { DEFAULT_PET_SETTINGS } from './petRules';

// The phone sheet's animation library does not load under Jest: its content is drawn in place while open.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: ({ open, children }: { open: boolean; children: ReactNode }) => (open ? children : null) }));

const mockWork = { business: { id: 'b1', timezone: 'Asia/Dubai' }, branch: { id: 'br1', mode: 'pets' }, role: 'owner' };
jest.mock('@/features/auth/session', () => ({ useWorkspace: () => mockWork }));

const mockSave = jest.fn();
let mockPets: unknown[] = [];
let mockVisits: unknown[] = [];
const mockIdle = { mutate: jest.fn(), isPending: false, error: null };
jest.mock('./api', () => ({
  useCustomerPets: () => ({ data: mockPets }),
  usePetSettings: () => ({ data: mockSettings }),
  useSavePet: () => ({ mutate: mockSave, isPending: false, error: null }),
  usePetGone: () => mockIdle,
  usePetVisits: () => ({ data: mockVisits }),
  useSaveVaccination: () => mockIdle,
  useRemoveVaccination: () => mockIdle,
}));
const mockSettings = { ...DEFAULT_PET_SETTINGS, required_dog: ['Rabies', 'DHPP'] };

const today = branchToday('Asia/Dubai');
const rex = {
  id: 'p1', name: 'Rex', kind: 'dog', breed: 'Husky', size: 'large', weight_g: 30_000, coat: 'double', born_on: null,
  allergies: 'Oatmeal', warnings: ['Bites'], notes: 'Hold the lead', gone_at: null,
  vaccinations: [{ id: 'v1', name: 'Rabies', given_on: null, expires_on: shiftBusinessDate(today, -1) }],
};

warmUpRendering();
beforeEach(() => {
  mockPets = [rex];
  mockSave.mockClear();
  Object.assign(mockWork, { role: 'owner', branch: { id: 'br1', mode: 'pets' } });
});

it('shows what the groomer must know before opening anything', async () => {
  await renderInApp(<CustomerPets customerId="c1" />);
  expect(screen.getByText('Husky · Large · 30 kg · Double coat')).toBeOnTheScreen();
  expect(screen.getByText('Bites')).toBeOnTheScreen();
  expect(screen.getByText('Allergies: Oatmeal')).toBeOnTheScreen();
  expect(screen.getByText('Rabies Expired')).toBeOnTheScreen();
  expect(screen.getByText('Vaccination Missing: DHPP')).toBeOnTheScreen();
});

it('a pet with none of the asked vaccinations says so, though nothing was ever saved', async () => {
  mockPets = [{ ...rex, vaccinations: [] }];
  await renderInApp(<CustomerPets customerId="c1" />);
  expect(screen.getByText('Vaccination Missing: DHPP, Rabies')).toBeOnTheScreen();
});

it('says when the pet was last groomed, and opens every visit', async () => {
  mockVisits = [
    { pet_id: 'p1', sale_id: 's2', business_date: '2026-12-10', services: ['Full Groom', 'Nail Trim'], staff_name: 'Ana' },
    { pet_id: 'p1', sale_id: 's1', business_date: '2026-11-02', services: ['Bath'], staff_name: null },
  ];
  await renderInApp(<CustomerPets customerId="c1" />);
  expect(screen.getByText('Last Groom: 10 Dec 2026')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Visits (2)'));
  expect(screen.getByText('Full Groom + Nail Trim')).toBeOnTheScreen();
  expect(screen.getByText('Bath')).toBeOnTheScreen();
  mockVisits = [];
});

it('a new dog takes its size from its weight, until someone picks another', async () => {
  mockPets = [];
  await renderInApp(<CustomerPets customerId="c1" />);
  await fireEvent.press(screen.getByText('Add Pet'));
  await fireEvent.press(screen.getByTestId('pet-save'));
  expect(mockSave).not.toHaveBeenCalled(); // no name yet
  await fireEvent.changeText(screen.getByTestId('pet-name'), ' Luna ');
  await fireEvent.changeText(screen.getByTestId('pet-weight'), '12');
  await fireEvent.press(screen.getByTestId('pet-save'));
  expect(mockSave.mock.calls[0][0]).toMatchObject({ customer_id: 'c1', name: 'Luna', kind: 'dog', weight_g: 12_000, size: 'medium' });
  await fireEvent.press(screen.getByTestId('pet-size-large'));
  await fireEvent.press(screen.getByTestId('pet-save'));
  expect(mockSave.mock.calls[1][0]).toMatchObject({ weight_g: 12_000, size: 'large' });
});

it('a groomer changes what is on the table, and cannot rename the pet or add one', async () => {
  mockWork.role = 'staff';
  await renderInApp(<CustomerPets customerId="c1" />);
  expect(screen.queryByText('Add Pet')).toBeNull();
  await fireEvent.press(screen.getByTestId('pet-edit-Rex'));
  expect(screen.queryByTestId('pet-name')).toBeNull();
  expect(screen.queryByTestId('pet-gone')).toBeNull();
  expect(screen.getByTestId('pet-weight')).toBeOnTheScreen();
});

it('another kind of salon never sees the word, unless its customer has pets', async () => {
  mockWork.branch = { id: 'br1', mode: 'gents' };
  mockPets = [];
  await renderInApp(<CustomerPets customerId="c1" />);
  expect(screen.queryByTestId('customer-pets')).toBeNull();
});
