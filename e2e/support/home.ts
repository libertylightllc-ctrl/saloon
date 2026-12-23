/** A salon with Home Service on (Release 4): one area, one service done at home and a customer 6 km away; and the map. */
import type { BrowserContext, Page } from '@playwright/test';

import {
  admin,
  createOwner,
  createStaff,
  dubaiDate,
  employeeOf,
  type Country,
  type Mode,
  type Owner,
  type StaffLogin,
} from './api';
import { SERVICE } from './catalog';
import { expect } from './fixtures';
import { id } from './ui';

export const PIN = { lat: 25.2, lng: 55.27 };
/** A pin some km north of the salon's (one degree of latitude is 111.195 km). */
export const north = (km: number) => ({
  lat: Math.round((PIN.lat + km / 111.195) * 1e6) / 1e6,
  lng: PIN.lng,
});
export const DAY = dubaiDate(2);

/** Chrome on a machine without a graphics card draws the map in software. */
export const MAP_BROWSER = { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] };

/** A plain map in place of the real one, so the tests need nothing from outside; `broken`: the map does not answer. */
export async function stubMap(on: Page | BrowserContext, broken = false) {
  await on.route('https://tiles.openfreemap.org/**', (route) =>
    broken
      ? route.abort()
      : route.fulfill({
          json: {
            version: 8,
            sources: {},
            layers: [{ id: 'land', type: 'background', paint: { 'background-color': 'white' } }],
          },
        }),
  );
}
export const mapReady = (page: Page, testId: string) =>
  expect(id(page, testId).locator('[data-map="ready"]')).toBeVisible({ timeout: 30_000 });

export interface HomeSalon {
  owner: Owner;
  service: string;
  serviceId: string;
  stylist: StaffLogin;
  employeeId: string;
  customerId: string;
  addressId: string;
  slug: string;
}

const ok = <T>(r: { data: T; error: unknown }) => {
  expect(r.error).toBeNull();
  return r.data;
};

export async function homeSalon(
  mode: Mode,
  opts: {
    businessName?: string;
    country?: Country;
    address?: { country_code: string; lines: Record<string, string>; note?: string };
    setUp?: boolean;
    name?: string;
  } = {},
): Promise<HomeSalon> {
  const owner = await createOwner(mode, {
    vat: true,
    openingCash: 10_000,
    businessName: opts.businessName,
    country: opts.country,
  });
  // Prices without VAT, 5% added at the till, as in the owner's example (AED 100 + 18 travel + 5.90 VAT = 123.90); and
  // the stylists see their clients' numbers, for the On My Way message.
  const now = ok(await admin.from('branches').select('settings').eq('id', owner.branchId).single());
  const settings = { ...(now!.settings as Record<string, unknown>), staff_see_phones: true };
  ok(
    await admin
      .from('branches')
      .update({ tax_inclusive: false, settings })
      .eq('id', owner.branchId)
      .select('id')
      .single(),
  );
  const service = SERVICE[mode].name;
  const stylist = await createStaff(owner, 'staff', { name: opts.name ?? 'Aisha' });
  const employeeId = await employeeOf(stylist.memberId);
  const found = ok(
    await admin
      .from('services')
      .select('id')
      .eq('business_id', owner.businessId)
      .eq('name', service)
      .single(),
  );
  const serviceId = found!.id as string;
  const customer = ok(
    await admin
      .from('customers')
      .insert({ business_id: owner.businessId, name: 'Rania Karim', phone: '+971 50 765 4321' })
      .select('id')
      .single(),
  );
  const customerId = customer!.id as string;
  let addressId = '';
  if (opts.setUp !== false) {
    ok(
      await owner.client.rpc('save_home_service', {
        p_branch: owner.branchId,
        p: { home_service: true, ...PIN, travel_min: 30, staff_home_pay: true },
      }),
    );
    ok(
      await owner.client.rpc('save_area', {
        p: {
          branch_id: owner.branchId,
          name: 'Near Us',
          shape: 'radius',
          radius_m: 10_000,
          fee_kind: 'per_km',
          fee_minor: 300,
          min_order_minor: 5_000,
        },
      }),
    );
    ok(
      await admin
        .from('services')
        .update({ place: 'both', home_price_minor: 10_000 })
        .eq('id', serviceId)
        .select('id')
        .single(),
    );
    addressId = ok(
      await owner.client.rpc('save_address', {
        p: {
          branch_id: owner.branchId,
          customer_id: customerId,
          ...(opts.address ?? {
            country_code: 'AE',
            lines: { building: 'Villa 12', street: 'Street 9', area: 'Al Safa 2', city: 'Dubai' },
            note: 'Blue gate, ring twice',
          }),
          ...north(6),
        },
      }),
    ) as string;
  }
  ok(await owner.client.rpc('set_online_booking', { p_branch: owner.branchId, p_on: true }));
  const branch = ok(
    await admin.from('branches').select('booking_slug').eq('id', owner.branchId).single(),
  );
  return {
    owner,
    service,
    serviceId,
    stylist,
    employeeId,
    customerId,
    addressId,
    slug: branch!.booking_slug as string,
  };
}

export async function bookHome(s: HomeSalon, time = '12:00', day = DAY): Promise<string> {
  return ok(
    await s.owner.client.rpc('create_appointment', {
      p: {
        branch_id: s.owner.branchId,
        kind: 'booking',
        customer_id: s.customerId,
        service_ids: [s.serviceId],
        employee_id: s.employeeId,
        scheduled_at: `${day}T${time}:00+04:00`,
        home: { address_id: s.addressId },
      },
    }),
  ) as string;
}
