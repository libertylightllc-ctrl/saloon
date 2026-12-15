import { fireEvent, screen } from '@testing-library/react-native';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';
import { Avatar } from '@/ui';

import { circlePath, SalonLogo, salonInitials } from './SalonLogo';

jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));
let mockBranch: { logo_path: string | null; logo_square_path: string | null };
jest.mock('@/features/auth/session', () => ({
  useWorkspace: () => ({ business: { id: 'b-1', name: 'Red Rose Beauty Parlour' }, branch: { id: 'br-1', ...mockBranch } }),
}));
jest.mock('@/features/settings/logo', () => ({ logoUrl: (path: string) => `https://logos.test/${path}` }));

warmUpRendering();
beforeEach(() => {
  mockBranch = { logo_path: null, logo_square_path: null };
});

describe("the salon's logo circle (logo brief, 16 Dec 2026)", () => {
  it("shows the salon's initials: the first letters of its first two words", () => {
    expect(salonInitials('Red Rose Beauty Parlour')).toBe('RR');
    expect(salonInitials('Al Barsha Gents')).toBe('AB');
    expect(salonInitials('Jumeirah Ladies Salon & Spa')).toBe('JL');
    expect(salonInitials('OWNER')).toBe('O');
    expect(salonInitials('صالون الورد')).toBe('صا');
  });

  it('shows the owner’s crop, else the whole older logo (centred), else none', () => {
    expect(circlePath({ logo_path: 'b/old.png', logo_square_path: 'b/crop.png' })).toBe('b/crop.png');
    expect(circlePath({ logo_path: 'b/old.png', logo_square_path: null })).toBe('b/old.png');
    expect(circlePath({ logo_path: null, logo_square_path: null })).toBeNull();
  });

  it("without a logo: the initials in the salon type's tint and accent (rose on a Women's Beauty Parlour)", async () => {
    await renderInApp(<SalonLogo size={72} />, { mode: 'ladies' });
    expect(screen.getByTestId('salon-logo-circle')).toHaveStyle({ backgroundColor: '#FBEAF0', borderColor: '#FFFFFF' });
    expect(screen.getByTestId('salon-logo-letters')).toHaveStyle({ color: '#A8345F' });
    expect(screen.getByText('RR')).toBeOnTheScreen();
  });

  it('with a logo: the picture fills the whole circle, inside a thin white ring', async () => {
    mockBranch = { logo_path: 'b-1/receipt.png', logo_square_path: 'b-1/crop.png' };
    await renderInApp(<SalonLogo size={64} />, { mode: 'ladies' });
    const picture = screen.getByTestId('salon-logo-picture');
    expect(picture.props.source).toEqual({ uri: 'https://logos.test/b-1/crop.png' });
    expect(picture).toHaveStyle({ width: 60, height: 60 });
    expect(screen.getByTestId('salon-logo-circle')).toHaveStyle({ borderWidth: 2 });
    expect(screen.queryByTestId('salon-logo-letters')).toBeNull();
  });

  it("the More card: the person's initials on the corner, in the salon type's colours", async () => {
    await renderInApp(<SalonLogo size={72} badge="Reem Rashid" />, { mode: 'ladies' });
    expect(screen.getByTestId('salon-logo-badge')).toHaveStyle({ backgroundColor: '#FBEAF0' });
    // The salon's initials in the circle, the person's on the corner (here both RR).
    expect(screen.getAllByText('RR')).toHaveLength(2);
  });

  it('the camera button only when given (owners on Your Profile)', async () => {
    const edit = jest.fn();
    await renderInApp(<SalonLogo size={112} onEdit={edit} />);
    fireEvent.press(screen.getByLabelText('Change Salon Logo'));
    expect(edit).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('salon-logo-circle')).toHaveStyle({ borderWidth: 3 });
  });

  it('no camera button for staff', async () => {
    await renderInApp(<SalonLogo size={112} />);
    expect(screen.queryByTestId('salon-logo-edit')).toBeNull();
  });

  it("initials circles follow the salon type too (rose on a Women's Beauty Parlour)", async () => {
    await renderInApp(<Avatar name="Reem Rashid" testID="person" />, { mode: 'ladies' });
    expect(screen.getByTestId('person')).toHaveStyle({ backgroundColor: '#FBEAF0' });
    expect(screen.getByTestId('person-letter')).toHaveStyle({ color: '#A8345F' });
  });

  it('staff with their own colour keep it (the calendar uses it)', async () => {
    await renderInApp(<Avatar name="Aisha Rahman" color="#2E7D6B" testID="staff" />, { mode: 'ladies' });
    expect(screen.getByTestId('staff')).toHaveStyle({ backgroundColor: '#2E7D6B' });
  });
});
