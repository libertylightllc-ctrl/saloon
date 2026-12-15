import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { AccessibilityInfo, Animated, StyleSheet, Text as RNText } from 'react-native';

import { useTerms } from '@/features/mode/useTerms';
import { setActiveCurrency } from '@/lib/money';
import { midnight, themes, type Mode } from '@/theme';

import { Avatar, firstLetter, initials, logoBox } from './Avatar';
import { Button } from './Button';
import { DateField } from './DateField';
import { FormError } from './FormError';
import { HeaderBand } from './HeaderBand';
import { useOnBand } from './layoutContext';
import { MoneyInput } from './MoneyInput';
import { QueryState } from './QueryState';
import { SegmentTabs } from './SegmentTabs';
import { StatusPill } from './StatusPill';
import { Stepper } from './Stepper';
import { SuccessCheck } from './SuccessCheck';
import { renderInApp, warmUpRendering } from './testUtils';

warmUpRendering();

describe('Stepper', () => {
  it('shows Add at zero, then counts', async () => {
    const onChange = jest.fn();
    const { rerender } = await renderInApp(
      <Stepper value={0} onChange={onChange} itemLabel="Haircut" />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Add Haircut' }));
    expect(onChange).toHaveBeenLastCalledWith(1);

    await rerender(<Stepper value={2} onChange={onChange} itemLabel="Haircut" />);
    expect(screen.getByText('2')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'One more Haircut' }));
    expect(onChange).toHaveBeenLastCalledWith(3);
    await fireEvent.press(screen.getByRole('button', { name: 'One less Haircut' }));
    expect(onChange).toHaveBeenLastCalledWith(1);
  });
});

describe('Button', () => {
  it('does not fire when disabled', async () => {
    const onPress = jest.fn();
    await renderInApp(<Button label="Save Sale" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button', { name: 'Save Sale' }));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('StatusPill', () => {
  it('uses the translated status name', async () => {
    await renderInApp(<StatusPill status="in_progress" />);
    expect(screen.getByText('In Progress')).toBeOnTheScreen();
  });
});

describe('SegmentTabs', () => {
  it('shows a red count on a tab with something waiting, "9+" above nine, none at zero', async () => {
    const items = [
      { key: 'support', label: 'Support', badge: 3 },
      { key: 'pilot', label: 'Pilot', badge: 12 },
      { key: 'salons', label: 'Salons', badge: 0 },
    ] as const;
    await renderInApp(<SegmentTabs items={items} value="salons" onChange={jest.fn()} testID="tabs" />);
    expect(screen.getByTestId('tabs-support-badge')).toHaveTextContent('3');
    expect(screen.getByTestId('tabs-pilot-badge')).toHaveTextContent('9+');
    expect(screen.queryByTestId('tabs-salons-badge')).toBeNull();
    expect(screen.getByLabelText('Support, 3')).toBeOnTheScreen();
  });
});

describe('MoneyInput', () => {
  it('turns typed text into fils and flags junk', async () => {
    const onChange = jest.fn();
    await renderInApp(<MoneyInput label="Cash counted" value={null} onChange={onChange} />);
    const input = screen.getByLabelText('Cash counted');
    await fireEvent.changeText(input, '25.5');
    expect(onChange).toHaveBeenLastCalledWith(2550);
    await fireEvent.changeText(input, '25.555');
    expect(onChange).toHaveBeenLastCalledWith(null);
    expect(screen.getByText('Enter an amount like 25 or 25.50.')).toBeOnTheScreen();
  });
});

function BandProbe() {
  return <RNText>{useOnBand() ? 'on band' : 'off band'}</RNText>;
}

// Every salon type wears the navy band (Midnight & Mint, redesign Part 4).
describe.each<[Mode, string]>([
  ['gents', 'on band'],
  ['ladies', 'on band'],
])('HeaderBand in %s', (mode, expected) => {
  it(`puts its children ${expected}`, async () => {
    await renderInApp(
      <HeaderBand title="Queue">
        <BandProbe />
      </HeaderBand>,
      { mode },
    );
    expect(screen.getByText('Queue')).toBeOnTheScreen();
    expect(screen.getByText(expected)).toBeOnTheScreen();
  });

  it('writes its title and subtitle in the band colours, not navy on navy', async () => {
    await renderInApp(<HeaderBand title="Cash Closing" subtitle="Saturday" />, { mode });
    expect(screen.getByText('Cash Closing')).toHaveStyle({ color: midnight.colors.onBand });
    expect(screen.getByText('Saturday')).toHaveStyle({ color: midnight.colors.onBandMuted });
  });
});

function TermsProbe() {
  const terms = useTerms();
  return <RNText>{`${terms.staff} · ${terms.station} · ${terms.anyStaff}`}</RNText>;
}

describe('useTerms', () => {
  it('follows the mode', async () => {
    await renderInApp(<TermsProbe />, { mode: 'gents' });
    expect(screen.getByText('Barber · Chair · Any Barber')).toBeOnTheScreen();
  });

  it('says Stylist in ladies mode', async () => {
    await renderInApp(<TermsProbe />, { mode: 'ladies' });
    expect(screen.getByText('Stylist · Station · Any Stylist')).toBeOnTheScreen();
  });
});

describe('initials', () => {
  it('takes the first and last word', () => {
    expect(initials('Ahmed Khan')).toBe('AK');
    expect(initials('Fatima Al Mansoori')).toBe('FM');
    expect(initials('Rafiq')).toBe('R');
    expect(initials('  ')).toBe('');
  });

  it('uses letters only (a numbered name keeps its letter)', () => {
    expect(initials('Red 001')).toBe('R');
    expect(initials('Staff 2 Noor')).toBe('SN');
    expect(initials('007')).toBe('');
    expect(initials('مريم')).toBe('م');
  });
});

describe("the salon's mark on Home (Arafath, 15 Dec 2026)", () => {
  it("shows one letter of the salon's name", () => {
    expect(firstLetter('Bella Salon & Spa')).toBe('B');
    expect(firstLetter('  4U Barbers')).toBe('U');
    expect(firstLetter('صالون الورد')).toBe('ص');
    expect(firstLetter('')).toBe('');
  });

  it('fits a logo whole inside the circle, wide or square', () => {
    for (const ratio of [1, 2.5, 4, 0.5]) {
      const box = logoBox(42, ratio);
      // The corners stay inside the circle, and the box has the logo's shape (to the pixel; the logo is drawn "contain").
      expect(Math.hypot(box.width, box.height)).toBeLessThanOrEqual(42);
      expect(Math.abs(box.width / box.height - ratio) / ratio).toBeLessThan(0.06);
    }
    expect(logoBox(42, 1)).toEqual({ width: 26, height: 26 });
    expect(logoBox(42, 2.5).width).toBeGreaterThan(logoBox(42, 1).width);
    expect(logoBox(42, Number.NaN)).toEqual(logoBox(42, 1));
  });

  it("without a logo, draws the letter in the salon type's accent on its tint", async () => {
    // The owner's palette (15 Dec 2026): each type's tint behind its accent, which Home passes as the circle's tone.
    const palette: Record<Mode, [string, string]> = {
      gents: ['#E3F6F2', '#0B6B5E'],
      ladies: ['#FBEAF0', '#A8345F'],
      unisex: ['#E6EFFA', '#1F5FA8'],
      wellness: ['#EAF3EC', '#3F6E4E'],
    };
    for (const [mode, [fill, ink]] of Object.entries(palette) as [Mode, [string, string]][]) {
      expect([themes[mode].colors.primary50, themes[mode].colors.primaryText]).toEqual([fill, ink]);
    }
    await renderInApp(<Avatar name="Noor Beauty Lounge" letters="N" tone={{ fill: '#FBEAF0', ink: '#A8345F' }} testID="mark" />);
    expect(screen.getByTestId('mark')).toHaveStyle({ backgroundColor: '#FBEAF0' });
    expect(screen.getByTestId('mark-letter')).toHaveStyle({ color: '#A8345F' });
    expect(screen.getByText('N')).toBeOnTheScreen();
  });
});

describe('SuccessCheck', () => {
  afterEach(() => jest.restoreAllMocks());

  it('shows the finished check without animating when Reduce Motion is on', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    const spring = jest.spyOn(Animated, 'spring');
    await renderInApp(<SuccessCheck />);
    await waitFor(() =>
      expect(screen.getByTestId('success-check', { includeHiddenElements: true })).toHaveStyle({
        opacity: 1,
      }),
    );
    expect(spring).not.toHaveBeenCalled();
  });

  it('animates the check when Reduce Motion is off', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const spring = jest.spyOn(Animated, 'spring');
    await renderInApp(<SuccessCheck />);
    await waitFor(() => expect(spring).toHaveBeenCalledTimes(2));
  });
});

describe('QueryState', () => {
  const loaded = <T,>(data: T) => ({ data, isPending: false, isError: false, error: null, refetch: () => undefined });
  const list = (rows: string[]) => <RNText>{rows.join(', ')}</RNText>;

  it('says a list is empty when it has nothing in it', async () => {
    await renderInApp(
      <QueryState query={loaded<string[]>([])} empty="No codes yet.">
        {list}
      </QueryState>,
    );
    expect(screen.getByText('No codes yet.')).toBeTruthy();
  });

  it('shows the list when it has rows, and the screen’s own empty rule wins', async () => {
    const { rerender } = await renderInApp(
      <QueryState query={loaded(['PILOT-DXB-07'])} empty="No codes yet.">
        {list}
      </QueryState>,
    );
    expect(screen.getByText('PILOT-DXB-07')).toBeTruthy();
    expect(screen.queryByText('No codes yet.')).toBeNull();
    await rerender(
      <QueryState query={loaded(['only one'])} isEmpty={(rows) => rows.length < 2} empty="Nothing to compare.">
        {list}
      </QueryState>,
    );
    expect(screen.getByText('Nothing to compare.')).toBeTruthy();
  });
});

describe('DateField', () => {
  it('picks a day on the month calendar instead of typing it, and an optional date can be cleared', async () => {
    const onChange = jest.fn();
    const { rerender } = await renderInApp(
      <DateField label="Expires" value="" onChange={onChange} min="2027-01-10" clearable testID="expires" />,
    );
    expect(screen.getByText('Choose a date')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('expires'));
    // January 2027 opens (the first day that can be picked); days before it cannot be picked.
    expect(screen.getByText('January 2027')).toBeOnTheScreen();
    expect(screen.getByTestId('expires-day-2027-01-09')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('expires-day-2027-01-24'));
    expect(onChange).toHaveBeenLastCalledWith('2027-01-24');
    expect(screen.queryByTestId('expires-calendar')).toBeNull();

    await rerender(<DateField label="Expires" value="2027-01-24" onChange={onChange} clearable testID="expires" />);
    expect(screen.getByText('24 Jan 2027')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('expires-clear'));
    expect(onChange).toHaveBeenLastCalledWith('');
  });

  it('jumps a year at a time for dates years ahead or back (#11)', async () => {
    const onChange = jest.fn();
    await renderInApp(<DateField label="Expires" value="2026-10-27" onChange={onChange} testID="expires" />);
    await fireEvent.press(screen.getByTestId('expires'));
    expect(screen.getByText('October 2026')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('expires-year-2028'));
    expect(screen.getByText('October 2028')).toBeOnTheScreen();
    // The shown year moves to the middle, so 2030 is now one tap away.
    await fireEvent.press(screen.getByTestId('expires-year-2030'));
    await fireEvent.press(screen.getByTestId('expires-day-2030-10-31'));
    expect(onChange).toHaveBeenLastCalledWith('2030-10-31');
  });

  it('writes the week’s day names smaller on the narrowest phones, so full names keep a gap between them', async () => {
    await renderInApp(<DateField label="Expires" value="2026-12-15" onChange={jest.fn()} testID="expires" />);
    await fireEvent.press(screen.getByTestId('expires'));
    const monday = () => StyleSheet.flatten(screen.getByText('Mo').props.style);
    expect(monday().fontSize).toBe(12); // a 390 px phone: the week is about 320 px wide
    await fireEvent(screen.getByTestId('expires-week'), 'layout', { nativeEvent: { layout: { width: 320, height: 40, x: 0, y: 0 } } });
    expect(monday().fontSize).toBe(12);
    await fireEvent(screen.getByTestId('expires-week'), 'layout', { nativeEvent: { layout: { width: 254, height: 40, x: 0, y: 0 } } });
    expect(monday().fontSize).toBe(10); // a 320 px phone
  });
});

describe('FormError', () => {
  // A salon in the UAE: amounts in AED (the app's default before a salon is known is USD).
  beforeAll(() => setActiveCurrency('AED'));
  afterAll(() => setActiveCurrency(null));
  it('says how much cash the drawer holds when a cash payment is bigger than the drawer', async () => {
    await renderInApp(<FormError error={{ message: 'not_enough_cash: 6000' }} />);
    expect(screen.getByTestId('form-error')).toHaveTextContent(
      'There isn’t enough cash in the drawer for this. Pay another way, or first add the cash you put in, on Cash closing. Cash in the drawer: AED\u00a060.00.',
    );
  });

  it('still names the short items when stock runs out', async () => {
    await renderInApp(<FormError error={{ message: 'insufficient_stock: Beard Color 20 ml' }} />);
    expect(screen.getByTestId('form-error')).toHaveTextContent('Not enough stock: Beard Color 20 ml');
  });
});
