/**
 * The one service picker (Release 3.1, part C): services by category with Select All / Clear All, the chosen ones on
 * top (a stepper for a package's sessions, 0 takes it out), search with "No service matches".
 */
import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { renderInApp, warmUpRendering } from '@/ui/testUtils';

import type { PackageItem } from '../api';
import { ServicePicker, ServiceTickPicker } from './ServicePicker';

// The phone sheet's animation library does not load under Jest; no sheet is opened here.
jest.mock('@/ui/BottomSheet', () => ({ BottomSheet: () => null }));

const service = (
  id: string,
  name: string,
  price_minor: number,
  category_id: string | null,
  status = 'active',
) => ({
  id,
  name,
  price_minor,
  category_id,
  status,
  recipe: [],
});

jest.mock('@/features/catalog/api', () => ({
  useCatalog: () => ({
    data: {
      categories: [
        { id: 'hair', name: 'Hair' },
        { id: 'beard', name: 'Beard' },
      ],
      services: [
        service('s1', 'Haircut', 2_500, 'hair'),
        service('s2', 'Kids Cut', 1_500, 'hair'),
        service('s3', 'Beard Trim', 1_500, 'beard'),
        service('s4', 'Head Massage', 3_000, null),
        service('s5', 'Old Shave', 1_000, 'beard', 'archived'),
      ],
      items: [],
    },
  }),
}));

warmUpRendering();

// What the picker sent last, kept by the test's own form.
const seen: { items: PackageItem[]; ids: string[] } = { items: [], ids: [] };
function Sessions() {
  const [value, setValue] = useState<PackageItem[]>([]);
  const change = (next: PackageItem[]) => {
    seen.items = next;
    setValue(next);
  };
  return (
    <ServicePicker
      businessId="b"
      label="Services And Sessions"
      value={value}
      onChange={change}
      withSessions
      testID="package"
    />
  );
}

function Ticks({ start }: { start: string[] }) {
  const [value, setValue] = useState(start);
  const change = (next: string[]) => {
    seen.ids = next;
    setValue(next);
  };
  return (
    <ServiceTickPicker
      businessId="b"
      label="Services It Covers"
      value={value}
      onChange={change}
      testID="membership"
    />
  );
}

describe('ServicePicker', () => {
  beforeEach(() => {
    seen.items = [];
    seen.ids = [];
  });

  it('groups the active services by category, those without one under Other Services', async () => {
    await renderInApp(<Sessions />);
    expect(screen.getByText('Hair')).toBeTruthy();
    expect(screen.getByText('Beard')).toBeTruthy();
    expect(screen.getByText('Other Services')).toBeTruthy();
    expect(screen.getByTestId('package-service-Head Massage')).toBeTruthy();
    expect(screen.queryByTestId('package-service-Old Shave')).toBeNull();
  });

  it('adds a service with 10 sessions, shows it on top with a stepper, and 0 takes it out', async () => {
    await renderInApp(<Sessions />);
    await fireEvent.press(screen.getByTestId('package-service-Haircut'));
    expect(seen.items).toEqual([{ service_id: 's1', sessions: 10 }]);
    expect(screen.getByText('Chosen')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('package-sessions-Haircut-plus'));
    expect(seen.items).toEqual([{ service_id: 's1', sessions: 11 }]);
    await fireEvent.press(screen.getByTestId('package-service-Haircut'));
    expect(seen.items).toEqual([]);
    expect(screen.queryByText('Chosen')).toBeNull();
  });

  it('selects and clears a whole category', async () => {
    await renderInApp(<Sessions />);
    await fireEvent.press(screen.getByTestId('package-select-all-Hair'));
    expect(seen.items.map((i) => i.service_id)).toEqual(['s1', 's2']);
    expect(screen.queryByTestId('package-select-all-Hair')).toBeNull();
    await fireEvent.press(screen.getByTestId('package-clear-Hair'));
    expect(seen.items).toEqual([]);
  });

  it('filters by what is typed and says when nothing matches', async () => {
    await renderInApp(<Sessions />);
    await fireEvent.changeText(screen.getByTestId('package-service-search'), 'trim');
    expect(screen.getByTestId('package-service-Beard Trim')).toBeTruthy();
    expect(screen.queryByTestId('package-service-Haircut')).toBeNull();
    await fireEvent.changeText(screen.getByTestId('package-service-search'), 'pedicure');
    expect(screen.getByText('No service matches “pedicure”.')).toBeTruthy();
  });

  it('with ticks only: a chosen service on top is taken off by its chip', async () => {
    await renderInApp(<Ticks start={['s3']} />);
    expect(screen.getByTestId('membership-chosen-Beard Trim')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('membership-service-Haircut'));
    expect(seen.ids).toEqual(['s3', 's1']);
    await fireEvent.press(screen.getByTestId('membership-chosen-Beard Trim'));
    expect(seen.ids).toEqual(['s1']);
  });
});
